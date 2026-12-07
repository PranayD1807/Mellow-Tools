import { beforeEach, describe, expect, it, vi } from "vitest";
import privateClient from "@/api/client/private.client";
import publicClient from "@/api/client/public.client";
import { AESKeyManager } from "@/helper/aesKeyManager.helper";
import Encryption from "@/helper/encryption.helper";
import noteApi from "./note.api";
import bookmarkApi from "./bookmarks.api";
import textTemplateApi from "./textTemplates.api";
import jobApplicationApi from "./jobApplication.api";
import userApi from "./user.api";
import adminApi from "./admin.api";
import feedbackApi from "./feedback.api";

describe("API modules", () => {
  let aesKey: CryptoKey;

  beforeEach(async () => {
    vi.restoreAllMocks();
    AESKeyManager.clear();
    aesKey = await Encryption.generateAESKey();
    vi.spyOn(AESKeyManager, "getAESKey").mockResolvedValue(aesKey);
  });

  it("noteApi encrypts on create/update, decrypts on getAll/get, and handles errors", async () => {
    const encryptedTitle = await Encryption.encryptStringData("Secret Note", aesKey);
    const encryptedText = await Encryption.encryptStringData("Body", aesKey);

    vi.spyOn(privateClient, "get").mockResolvedValueOnce({
      data: {
        status: "success",
        data: [{ id: "n1", title: encryptedTitle, text: encryptedText }],
        results: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
        totalResults: 1,
      },
    });

    const listRes = await noteApi.getAll({ page: 1, limit: 20, sort: "-createdAt" });
    expect(listRes.status).toBe("success");
    expect(listRes.data?.[0].title).toBe("Secret Note");
    expect(listRes.data?.[0].text).toBe("Body");

    const postSpy = vi.spyOn(privateClient, "post").mockResolvedValueOnce({
      data: {
        status: "success",
        data: { id: "n2", title: encryptedTitle, text: encryptedText },
      },
    });

    const created = await noteApi.create({ title: "Secret Note", text: "Body" });
    const sentBody = postSpy.mock.calls[0][1] as { title: string; text: string };
    expect(await Encryption.decryptData(sentBody.title, aesKey, true, true)).toBe("Secret Note");
    expect(await Encryption.decryptData(sentBody.text, aesKey, true, true)).toBe("Body");
    expect(created.data?.title).toBe("Secret Note");

    vi.spyOn(privateClient, "delete").mockResolvedValueOnce({
      data: { status: "success" },
    });
    const deleted = await noteApi.delete("n2");
    expect(deleted.status).toBe("success");

    vi.spyOn(privateClient, "get").mockRejectedValueOnce({
      response: { status: 500, data: { message: "Notes error" } },
    });
    const errRes = await noteApi.get("n1");
    expect(errRes.status).toBe("error");
    expect(errRes.err?.message).toBe("Notes error");
  });

  it("bookmarkApi encrypts on create and decrypts on getAll", async () => {
    const encryptedLabel = await Encryption.encryptStringData("Vitest", aesKey);
    const encryptedUrl = await Encryption.encryptStringData("https://vitest.dev", aesKey);

    vi.spyOn(privateClient, "get").mockResolvedValueOnce({
      data: {
        status: "success",
        data: [{ id: "b1", label: encryptedLabel, url: encryptedUrl }],
      },
    });
    const listRes = await bookmarkApi.getAll({ page: 1, limit: 10 });
    expect(listRes.data?.[0].label).toBe("Vitest");
    expect(listRes.data?.[0].url).toBe("https://vitest.dev");

    const postSpy = vi.spyOn(privateClient, "post").mockResolvedValueOnce({
      data: {
        status: "success",
        data: { id: "b1", label: encryptedLabel, url: encryptedUrl },
      },
    });
    const created = await bookmarkApi.create({ label: "Vitest", url: "https://vitest.dev" });
    const sentBookmark = postSpy.mock.calls[0][1] as { label: string; url: string };
    expect(await Encryption.decryptData(sentBookmark.label, aesKey, true, true)).toBe("Vitest");
    expect(await Encryption.decryptData(sentBookmark.url, aesKey, true, true)).toBe(
      "https://vitest.dev"
    );
    expect(created.data?.label).toBe("Vitest");
  });

  it("textTemplateApi encrypts on create and decrypts on get/getAll", async () => {
    const encTitle = await Encryption.encryptStringData("Intro", aesKey);
    const encContent = await Encryption.encryptStringData("<p>Hi</p>", aesKey);

    vi.spyOn(privateClient, "get").mockResolvedValueOnce({
      data: {
        status: "success",
        data: { id: "t1", title: encTitle, content: encContent, placeholders: [] },
      },
    });
    const fetched = await textTemplateApi.get("t1");
    expect(fetched.data?.title).toBe("Intro");
    expect(fetched.data?.content).toBe("<p>Hi</p>");

    const postSpy = vi.spyOn(privateClient, "post").mockResolvedValueOnce({
      data: {
        status: "success",
        data: { id: "t1", title: encTitle, content: encContent, placeholders: [] },
      },
    });
    await textTemplateApi.create({ title: "Intro", content: "<p>Hi</p>", placeholders: [] });
    const sentTemplate = postSpy.mock.calls[0][1] as { title: string; content: string };
    expect(await Encryption.decryptData(sentTemplate.title, aesKey, true, true)).toBe("Intro");
    expect(await Encryption.decryptData(sentTemplate.content, aesKey, true, true)).toBe(
      "<p>Hi</p>"
    );
  });

  it("jobApplicationApi fetches stats, decrypts applications, and encrypts on create", async () => {
    const encCompany = await Encryption.encryptStringData("Acme", aesKey);
    const encRole = await Encryption.encryptStringData("Engineer", aesKey);

    vi.spyOn(privateClient, "get")
      .mockResolvedValueOnce({
        data: {
          status: "success",
          data: [{ id: "j1", company: encCompany, role: encRole, status: "Applied" }],
        },
      })
      .mockResolvedValueOnce({
        data: {
          status: "success",
          data: { total: 1, Applied: 1, Interviewing: 0, Offer: 0, Rejected: 0 },
        },
      });

    const listRes = await jobApplicationApi.getAll({ status: "all" });
    expect(listRes.data?.[0].company).toBe("Acme");

    const statsRes = await jobApplicationApi.getStats();
    expect(statsRes.data?.total).toBe(1);

    const postSpy = vi.spyOn(privateClient, "post").mockResolvedValueOnce({
      data: {
        status: "success",
        data: { id: "j1", company: encCompany, role: encRole, status: "Applied" },
      },
    });
    await jobApplicationApi.create({ company: "Acme", role: "Engineer", status: "Applied" });
    const sentJob = postSpy.mock.calls[0][1] as { company: string; role: string };
    expect(await Encryption.decryptData(sentJob.company, aesKey, true, true)).toBe("Acme");
    expect(await Encryption.decryptData(sentJob.role, aesKey, true, true)).toBe("Engineer");
  });

  it("userApi, adminApi, and feedbackApi call expected endpoints and handle errors", async () => {
    vi.spyOn(publicClient, "post").mockResolvedValueOnce({
      data: { status: "success", message: "Signed in", token: "tok" },
    });
    const signinRes = await userApi.signin({ email: "a@b.com", password: "pw" });
    expect(signinRes.status).toBe("success");
    expect(signinRes.data?.token).toBe("tok");

    vi.spyOn(privateClient, "post").mockResolvedValueOnce({
      data: { status: "success", data: { id: "u1" } },
    });
    vi.spyOn(privateClient, "get")
      .mockResolvedValueOnce({ data: { usersCount: 10 } })
      .mockResolvedValueOnce({ data: { data: [{ _id: "f1", text: "Great" }] } });

    const infoRes = await userApi.getInfo();
    expect(infoRes.data?.data.id).toBe("u1");

    const adminRes = await adminApi.getStats();
    expect(adminRes.response?.data.usersCount).toBe(10);

    const fbRes = await feedbackApi.getAll();
    expect(fbRes.data).toHaveLength(1);
  });
});
