import { beforeEach, describe, expect, it, vi } from "vitest";
import LocalStorageConstants from "@/constants/localStorage.constants";
import Encryption from "./encryption.helper";
import { LocalStorageHelper } from "./localStorage.helper";
import { UserInfo } from "@/models/UserInfo";

describe("LocalStorageHelper", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("saves encrypted credentials and tokens to localStorage and restores the AES key", async () => {
    const aesKey = await Encryption.generateAESKey();
    const salt = Encryption.generatePasswordKeySalt();
    const password = "Password@123";
    const derivedKey = await Encryption.getPasswordDerivedKey(password, salt, 1000);
    const encryptedAESKey = await Encryption.encryptAESKey(aesKey, derivedKey);

    // Speed up PBKDF2 in test by using 1000 iterations while still exercising real WebCrypto
    const originalGetDerived = Encryption.getPasswordDerivedKey.bind(Encryption);
    vi.spyOn(Encryption, "getPasswordDerivedKey").mockImplementation((pw, s) =>
      originalGetDerived(pw, s, 1000)
    );

    const userInfo: UserInfo = {
      id: "user-1",
      email: "user@example.com",
      displayName: "Test User",
      passwordKeySalt: salt,
      encryptedAESKey,
    };

    await LocalStorageHelper.saveUserCreds({
      userInfo,
      password,
      jwtToken: "jwt-123",
      refreshToken: "refresh-456",
    });

    expect(localStorage.getItem(LocalStorageConstants.JWT_TOKEN)).toBe("jwt-123");
    expect(localStorage.getItem(LocalStorageConstants.REFRESH_TOKEN)).toBe("refresh-456");
    expect(localStorage.getItem(LocalStorageConstants.AES_REFRESH_TOKEN)).toBeTruthy();
    expect(
      localStorage.getItem(LocalStorageConstants.ENCRYPTED_AES_KEY_WITH_REFRESH_TOKEN)
    ).toBeTruthy();

    const restoredKey = await LocalStorageHelper.getAESKey();
    expect(restoredKey).toBeDefined();

    const originalRaw = new Uint8Array(await crypto.subtle.exportKey("raw", aesKey));
    const restoredRaw = new Uint8Array(await crypto.subtle.exportKey("raw", restoredKey!));
    expect(restoredRaw).toEqual(originalRaw);
  });

  it("throws when decrypting AES key fails with wrong password", async () => {
    const aesKey = await Encryption.generateAESKey();
    const salt = Encryption.generatePasswordKeySalt();
    const derivedKey = await Encryption.getPasswordDerivedKey("RightPass@1", salt, 1000);
    const encryptedAESKey = await Encryption.encryptAESKey(aesKey, derivedKey);

    const originalGetDerived = Encryption.getPasswordDerivedKey.bind(Encryption);
    vi.spyOn(Encryption, "getPasswordDerivedKey").mockImplementation((pw, s) =>
      originalGetDerived(pw, s, 1000)
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      LocalStorageHelper.saveUserCreds({
        userInfo: {
          id: "u1",
          email: "a@b.com",
          displayName: "User",
          passwordKeySalt: salt,
          encryptedAESKey,
        },
        password: "WrongPass@1",
        jwtToken: "jwt-should-not-persist",
      })
    ).rejects.toThrow("Failed to decrypt AES key");

    expect(localStorage.getItem(LocalStorageConstants.JWT_TOKEN)).toBeNull();
  });

  it("clears corrupted AES key storage and returns undefined in getAESKey", async () => {
    localStorage.setItem(LocalStorageConstants.AES_REFRESH_TOKEN, "invalid-token");
    localStorage.setItem(
      LocalStorageConstants.ENCRYPTED_AES_KEY_WITH_REFRESH_TOKEN,
      "corrupted-payload"
    );

    const key = await LocalStorageHelper.getAESKey();

    expect(key).toBeUndefined();
    expect(localStorage.getItem(LocalStorageConstants.AES_REFRESH_TOKEN)).toBeNull();
    expect(
      localStorage.getItem(LocalStorageConstants.ENCRYPTED_AES_KEY_WITH_REFRESH_TOKEN)
    ).toBeNull();
  });

  it("persists user info and clears storage on logoutUser", () => {
    LocalStorageHelper.setUserInfo("Alice", "alice@example.com", "id-42", "MIGRATED", true);

    const stored = JSON.parse(localStorage.getItem(LocalStorageConstants.USER) || "{}");
    expect(stored).toEqual({
      displayName: "Alice",
      email: "alice@example.com",
      userId: "id-42",
      encryptionStatus: "MIGRATED",
      isAdmin: true,
    });

    LocalStorageHelper.logoutUser();
    expect(localStorage.length).toBe(0);
  });
});
