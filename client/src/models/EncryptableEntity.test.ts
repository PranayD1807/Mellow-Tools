import { beforeEach, describe, expect, it, vi } from "vitest";
import { EncryptableEntity } from "./EncryptableEntity";
import { AESKeyManager } from "@/helper/aesKeyManager.helper";
import Encryption from "@/helper/encryption.helper";

class SampleEntity extends EncryptableEntity {
  title = "";
  tags: string[] = [];
  meta: { label: string; count: number } = { label: "", count: 0 };
  publicNote = "";

  encryptFields(): (keyof this)[] {
    return ["title", "tags", "meta"];
  }
}

describe("EncryptableEntity", () => {
  let aesKey: CryptoKey;

  beforeEach(async () => {
    vi.restoreAllMocks();
    AESKeyManager.clear();
    aesKey = await Encryption.generateAESKey();
    vi.spyOn(AESKeyManager, "getAESKey").mockResolvedValue(aesKey);
  });

  it("encrypts and decrypts string, array, and nested object fields while leaving unlisted fields untouched", async () => {
    const entity = new SampleEntity();
    entity.title = "Secret Title";
    entity.tags = ["alpha", "beta"];
    entity.meta = { label: "private", count: 7 };
    entity.publicNote = "stay-plain";

    const encrypted = await entity.encrypt();
    expect(encrypted.title).not.toBe("Secret Title");
    expect(encrypted.tags[0]).not.toBe("alpha");
    expect(encrypted.meta.label).not.toBe("private");
    expect(encrypted.meta.count).toBe(7);
    expect(encrypted.publicNote).toBe("stay-plain");

    // Calling encrypt again should be idempotent (skips already-encrypted strings)
    const doubleEncrypted = await Object.assign(new SampleEntity(), encrypted).encrypt();
    expect(doubleEncrypted.title).toBe(encrypted.title);

    const decrypted = await Object.assign(new SampleEntity(), encrypted).decrypt();
    expect(decrypted.title).toBe("Secret Title");
    expect(decrypted.tags).toEqual(["alpha", "beta"]);
    expect(decrypted.meta).toEqual({ label: "private", count: 7 });
    expect(decrypted.publicNote).toBe("stay-plain");
  });

  it("throws on encrypt when AES key is missing, and returns data as-is on decrypt", async () => {
    vi.spyOn(AESKeyManager, "getAESKey").mockResolvedValue(undefined);

    const entity = new SampleEntity();
    entity.title = "Plain Title";

    await expect(entity.encrypt()).rejects.toThrow("Missing AES key for encryption");

    const decrypted = await entity.decrypt();
    expect(decrypted.title).toBe("Plain Title");
  });
});
