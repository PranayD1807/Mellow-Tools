import { beforeEach, describe, expect, it, vi } from "vitest";
import Encryption from "./encryption.helper";

describe("Encryption", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("generates and imports a 256-bit AES-GCM key", async () => {
    const key = await Encryption.generateAESKey();
    expect(key.type).toBe("secret");
    expect(key.algorithm.name).toBe("AES-GCM");

    const raw = await crypto.subtle.exportKey("raw", key);
    const imported = await Encryption.importAESKey(raw);
    expect(imported.algorithm.name).toBe("AES-GCM");
    expect(imported.usages).toEqual(expect.arrayContaining(["encrypt", "decrypt"]));
  });

  it("generates distinct base64 password salts", () => {
    const saltA = Encryption.generatePasswordKeySalt();
    const saltB = Encryption.generatePasswordKeySalt();

    expect(typeof saltA).toBe("string");
    expect(saltA.length).toBeGreaterThan(0);
    expect(saltA).not.toBe(saltB);
  });

  it("derives deterministic password keys for same password and salt", async () => {
    const salt = Encryption.generatePasswordKeySalt();
    const key1 = await Encryption.getPasswordDerivedKey("StrongPass1!", salt, 1000);
    const key2 = await Encryption.getPasswordDerivedKey("StrongPass1!", salt, 1000);

    const raw1 = new Uint8Array(await crypto.subtle.exportKey("raw", key1));
    const raw2 = new Uint8Array(await crypto.subtle.exportKey("raw", key2));

    expect(raw1).toEqual(raw2);
  });

  it("encrypts and decrypts string data including unicode", async () => {
    const key = await Encryption.generateAESKey();
    const plaintext = "Confidential note 🔒 — café 日本語";

    const encrypted = await Encryption.encryptStringData(plaintext, key);
    expect(encrypted).not.toBe(plaintext);

    const decrypted = await Encryption.decryptData(encrypted, key);
    expect(decrypted).toBe(plaintext);
  });

  it("returns original string on decryptData failure unless throwOnError is true", async () => {
    const key = await Encryption.generateAESKey();
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const fallback = await Encryption.decryptData("legacy-plaintext", key);
    expect(fallback).toBe("legacy-plaintext");
    expect(warnSpy).toHaveBeenCalledTimes(1);

    warnSpy.mockClear();
    const silentFallback = await Encryption.decryptData("legacy-plaintext", key, true);
    expect(silentFallback).toBe("legacy-plaintext");
    expect(warnSpy).not.toHaveBeenCalled();

    await expect(
      Encryption.decryptData("legacy-plaintext", key, true, true)
    ).rejects.toThrow();
  });

  it("detects whether a string is encrypted with the given key via isEncrypted", async () => {
    const key = await Encryption.generateAESKey();
    const otherKey = await Encryption.generateAESKey();
    const ciphertext = await Encryption.encryptStringData("secret-payload", key);

    expect(await Encryption.isEncrypted(ciphertext, key)).toBe(true);
    expect(await Encryption.isEncrypted(ciphertext, otherKey)).toBe(false);
    expect(await Encryption.isEncrypted("not encrypted", key)).toBe(false);
  });

  it("encrypts and decrypts an AES key using a password-derived key", async () => {
    const aesKey = await Encryption.generateAESKey();
    const salt = Encryption.generatePasswordKeySalt();
    const derivedKey = await Encryption.getPasswordDerivedKey("MyPass@123", salt, 1000);
    const wrongKey = await Encryption.getPasswordDerivedKey("WrongPass@123", salt, 1000);

    const encryptedKey = await Encryption.encryptAESKey(aesKey, derivedKey);
    const decryptedKey = await Encryption.decryptEncryptedAESKey(encryptedKey, derivedKey);

    const originalRaw = new Uint8Array(await crypto.subtle.exportKey("raw", aesKey));
    const decryptedRaw = new Uint8Array(await crypto.subtle.exportKey("raw", decryptedKey));
    expect(decryptedRaw).toEqual(originalRaw);

    await expect(
      Encryption.decryptEncryptedAESKey(encryptedKey, wrongKey)
    ).rejects.toThrow();
  });

  it("encrypts and decrypts an AES key using a refresh token", async () => {
    const aesKey = await Encryption.generateAESKey();
    const refreshToken = Encryption.generateRefreshToken();

    const encrypted = await Encryption.encryptAESKeyWithRefreshToken(aesKey, refreshToken);
    const restored = await Encryption.decryptAESKeyWithRefreshToken(encrypted, refreshToken);

    const originalRaw = new Uint8Array(await crypto.subtle.exportKey("raw", aesKey));
    const restoredRaw = new Uint8Array(await crypto.subtle.exportKey("raw", restored));
    expect(restoredRaw).toEqual(originalRaw);
  });
});
