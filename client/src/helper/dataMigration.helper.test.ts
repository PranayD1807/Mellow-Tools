import { beforeEach, describe, expect, it, vi } from "vitest";
import { DataMigrationHelper } from "./dataMigration.helper";
import { AESKeyManager } from "./aesKeyManager.helper";
import Encryption from "./encryption.helper";
import noteApi from "@/api/modules/note.api";
import bookmarksApi from "@/api/modules/bookmarks.api";
import textTemplatesApi from "@/api/modules/textTemplates.api";
import jobApplicationApi from "@/api/modules/jobApplication.api";
import diaryApi from "@/api/modules/diary.api";
import { TextNote } from "@/models/TextNote";

describe("DataMigrationHelper", () => {
  let aesKey: CryptoKey;

  beforeEach(async () => {
    vi.restoreAllMocks();
    AESKeyManager.clear();
    aesKey = await Encryption.generateAESKey();
    vi.spyOn(AESKeyManager, "getAESKey").mockResolvedValue(aesKey);
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  describe("isFieldEncrypted & hasUnencryptedFields", () => {
    it("treats null, undefined, empty string, empty containers, and non-strings as safe", async () => {
      expect(await DataMigrationHelper.isFieldEncrypted(null, aesKey)).toBe(true);
      expect(await DataMigrationHelper.isFieldEncrypted(undefined, aesKey)).toBe(true);
      expect(await DataMigrationHelper.isFieldEncrypted("", aesKey)).toBe(true);
      expect(await DataMigrationHelper.isFieldEncrypted([], aesKey)).toBe(true);
      expect(await DataMigrationHelper.isFieldEncrypted({}, aesKey)).toBe(true);
      expect(await DataMigrationHelper.isFieldEncrypted(12345, aesKey)).toBe(true);
      expect(await DataMigrationHelper.isFieldEncrypted(false, aesKey)).toBe(true);
    });

    it("detects short or unencrypted strings and checks nested arrays/objects recursively", async () => {
      const encryptedTitle = await Encryption.encryptStringData("Encrypted Title", aesKey);
      const encryptedBody = await Encryption.encryptStringData("Encrypted Body", aesKey);

      expect(await DataMigrationHelper.isFieldEncrypted("short", aesKey)).toBe(false);
      expect(
        await DataMigrationHelper.isFieldEncrypted("this is definitely a long plaintext string", aesKey)
      ).toBe(false);
      expect(await DataMigrationHelper.isFieldEncrypted(encryptedTitle, aesKey)).toBe(true);

      expect(
        await DataMigrationHelper.isFieldEncrypted([encryptedTitle, encryptedBody], aesKey)
      ).toBe(true);
      expect(
        await DataMigrationHelper.isFieldEncrypted([encryptedTitle, "plain"], aesKey)
      ).toBe(false);

      expect(
        await DataMigrationHelper.isFieldEncrypted(
          { nested: { a: encryptedTitle, b: encryptedBody } },
          aesKey
        )
      ).toBe(true);
      expect(
        await DataMigrationHelper.isFieldEncrypted(
          { nested: { a: encryptedTitle, b: "unencrypted item" } },
          aesKey
        )
      ).toBe(false);
    });

    it("checks only specified encryptFields in hasUnencryptedFields", async () => {
      const encryptedTitle = await Encryption.encryptStringData("Secret Title", aesKey);
      const item = {
        id: "1",
        title: encryptedTitle,
        text: "plaintext note body",
        unlistedPlainField: "ignored",
      };

      expect(await DataMigrationHelper.hasUnencryptedFields(item, ["title"], aesKey)).toBe(false);
      expect(
        await DataMigrationHelper.hasUnencryptedFields(item, ["title", "text"], aesKey)
      ).toBe(true);
    });
  });

  describe("migrateCollection", () => {
    it("throws when AES key is unavailable", async () => {
      vi.spyOn(AESKeyManager, "getAESKey").mockResolvedValue(undefined);

      await expect(
        DataMigrationHelper.migrateCollection("Notes", [], ["title"], vi.fn())
      ).rejects.toThrow("AES key not available");
    });

    it("skips already-encrypted items and batch-updates plaintext items", async () => {
      const encryptedNote = new TextNote();
      encryptedNote.id = "n1";
      encryptedNote.title = await Encryption.encryptStringData("Already Encrypted", aesKey);
      encryptedNote.text = await Encryption.encryptStringData("Encrypted Body", aesKey);

      const plainNote = new TextNote();
      plainNote.id = "n2";
      plainNote.title = "Plain Title";
      plainNote.text = "Plain Body";

      const bulkUpdateFn = vi.fn().mockResolvedValue({ status: "success" });

      const res = await DataMigrationHelper.migrateCollection(
        "Notes",
        [encryptedNote, plainNote],
        TextNote.encryptFields(),
        bulkUpdateFn
      );

      expect(res.total).toBe(2);
      expect(res.alreadyEncrypted).toBe(1);
      expect(res.encrypted).toBe(1);
      expect(res.failed).toBe(0);
      expect(bulkUpdateFn).toHaveBeenCalledTimes(1);

      const sentUpdates = bulkUpdateFn.mock.calls[0][0];
      expect(sentUpdates).toHaveLength(1);
      expect(sentUpdates[0].id).toBe("n2");
      expect(await Encryption.decryptData(sentUpdates[0].data.title, aesKey, true, true)).toBe(
        "Plain Title"
      );
      expect(await Encryption.decryptData(sentUpdates[0].data.text, aesKey, true, true)).toBe(
        "Plain Body"
      );
    });

    it("records per-item encryption failures and rolls back counts on bulkUpdate failure", async () => {
      const failingNote = new TextNote();
      failingNote.id = "bad-1";
      failingNote.title = "Plain";
      failingNote.text = "Body";
      vi.spyOn(failingNote, "encrypt").mockRejectedValue(new Error("Encrypt boom"));

      const validNote = new TextNote();
      validNote.id = "good-1";
      validNote.title = "Plain 2";
      validNote.text = "Body 2";

      const bulkUpdateFn = vi.fn().mockRejectedValue(new Error("Network failure"));

      const res = await DataMigrationHelper.migrateCollection(
        "Notes",
        [failingNote, validNote],
        TextNote.encryptFields(),
        bulkUpdateFn
      );

      expect(res.total).toBe(2);
      expect(res.encrypted).toBe(0);
      expect(res.failed).toBe(2);
      expect(res.errors).toEqual([
        { id: "bad-1", error: "Encrypt boom" },
        { id: "good-1", error: "Network failure" },
      ]);
    });

    it("rolls back counts when bulkUpdate resolves with an API error response", async () => {
      const validNote = new TextNote();
      validNote.id = "good-2";
      validNote.title = "Plain Title";
      validNote.text = "Plain Body";

      const bulkUpdateFn = vi.fn().mockResolvedValue({
        status: "error",
        data: null,
        err: { message: "Bulk update rejected", status: 500 },
      });

      const res = await DataMigrationHelper.migrateCollection(
        "Notes",
        [validNote],
        TextNote.encryptFields(),
        bulkUpdateFn
      );

      expect(res.total).toBe(1);
      expect(res.encrypted).toBe(0);
      expect(res.failed).toBe(1);
      expect(res.errors).toEqual([{ id: "good-2", error: "Bulk update rejected" }]);
    });
  });

  describe("migrateAllData", () => {
    it("paginates all collections, migrates plaintext records, and aggregates results", async () => {
      const plainNote = { id: "n1", title: "Note 1", text: "Hello" };
      const plainBookmark = {
        id: "b1",
        label: "Docs",
        url: "https://example.com",
        note: "Ref",
      };
      const plainTemplate = {
        id: "t1",
        title: "Template",
        content: "Hi {{name}}",
      };
      const plainJob = {
        id: "j1",
        company: "Acme",
        role: "Engineer",
        location: "Remote",
        note: "Applied",
      };

      const notesGetAllRaw = vi
        .spyOn(noteApi, "getAllRaw")
        .mockResolvedValue({ status: "success", data: [plainNote as never] });
      const notesBulkUpdate = vi
        .spyOn(noteApi, "bulkUpdate")
        .mockResolvedValue({ status: "success", data: { matchedCount: 1, modifiedCount: 1 } });

      vi.spyOn(bookmarksApi, "getAllRaw").mockResolvedValue({
        status: "success",
        data: [plainBookmark as never],
      });
      const bookmarksBulkUpdate = vi
        .spyOn(bookmarksApi, "bulkUpdate")
        .mockResolvedValue({ status: "success", data: { matchedCount: 1, modifiedCount: 1 } });

      vi.spyOn(textTemplatesApi, "getAllRaw").mockResolvedValue({
        status: "success",
        data: [plainTemplate as never],
      });
      const templatesBulkUpdate = vi
        .spyOn(textTemplatesApi, "bulkUpdate")
        .mockResolvedValue({ status: "success", data: { matchedCount: 1, modifiedCount: 1 } });

      vi.spyOn(jobApplicationApi, "getAllRaw").mockResolvedValue({
        status: "success",
        data: [plainJob as never],
      });
      const jobsBulkUpdate = vi
        .spyOn(jobApplicationApi, "bulkUpdate")
        .mockResolvedValue({ status: "success", data: { matchedCount: 1, modifiedCount: 1 } });

      const plainDiary = { id: "d1", title: "Plain diary", content: "Diary body" };
      vi.spyOn(diaryApi, "getAllRaw").mockResolvedValue({
        status: "success",
        data: [plainDiary as never],
      });
      const diaryBulkUpdate = vi
        .spyOn(diaryApi, "bulkUpdate")
        .mockResolvedValue({ status: "success", data: { matchedCount: 1, modifiedCount: 1 } });

      const result = await DataMigrationHelper.migrateAllData();

      expect(notesGetAllRaw).toHaveBeenCalledWith({ page: 1, limit: 100, sort: "_id" });
      expect(notesBulkUpdate).toHaveBeenCalledTimes(1);
      expect(bookmarksBulkUpdate).toHaveBeenCalledTimes(1);
      expect(templatesBulkUpdate).toHaveBeenCalledTimes(1);
      expect(jobsBulkUpdate).toHaveBeenCalledTimes(1);
      expect(diaryBulkUpdate).toHaveBeenCalledTimes(1);

      expect(result.success).toBe(true);
      expect(result.totalItems).toBe(5);
      expect(result.totalEncrypted).toBe(5);
      expect(result.totalAlreadyEncrypted).toBe(0);
      expect(result.totalFailed).toBe(0);
      expect(result.collections).toHaveLength(5);
    });

    it("captures collection-level fetch errors without aborting remaining collections", async () => {
      vi.spyOn(noteApi, "getAllRaw").mockRejectedValue(new Error("Notes fetch failed"));
      vi.spyOn(bookmarksApi, "getAllRaw").mockResolvedValue({ status: "success", data: [] });
      vi.spyOn(textTemplatesApi, "getAllRaw").mockResolvedValue({ status: "success", data: [] });
      vi.spyOn(jobApplicationApi, "getAllRaw").mockResolvedValue({ status: "success", data: [] });
      vi.spyOn(diaryApi, "getAllRaw").mockResolvedValue({ status: "success", data: [] });

      const result = await DataMigrationHelper.migrateAllData();

      expect(result.collections).toHaveLength(5);
      expect(result.collections[0]).toEqual({
        collectionName: "Notes",
        total: 0,
        encrypted: 0,
        alreadyEncrypted: 0,
        failed: 0,
        errors: [{ id: "collection", error: "Notes fetch failed" }],
      });
      expect(result.totalItems).toBe(0);
    });

    it("records collection error when getAllRaw resolves with an API error response", async () => {
      vi.spyOn(noteApi, "getAllRaw").mockResolvedValue({
        status: "error",
        data: null as never,
        err: { message: "Notes API error", status: "500" },
      });
      vi.spyOn(bookmarksApi, "getAllRaw").mockResolvedValue({ status: "success", data: [] });
      vi.spyOn(textTemplatesApi, "getAllRaw").mockResolvedValue({ status: "success", data: [] });
      vi.spyOn(jobApplicationApi, "getAllRaw").mockResolvedValue({ status: "success", data: [] });

      const result = await DataMigrationHelper.migrateAllData();

      expect(result.collections[0]).toEqual({
        collectionName: "Notes",
        total: 0,
        encrypted: 0,
        alreadyEncrypted: 0,
        failed: 0,
        errors: [{ id: "collection", error: "Notes API error" }],
      });
    });
  });
});
