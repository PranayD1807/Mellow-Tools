import { beforeEach, describe, expect, it, vi } from "vitest";
import { AESKeyManager } from "./aesKeyManager.helper";
import { LocalStorageHelper } from "./localStorage.helper";
import Encryption from "./encryption.helper";

describe("AESKeyManager", () => {
  beforeEach(() => {
    AESKeyManager.clear();
    vi.restoreAllMocks();
  });

  it("returns undefined when LocalStorageHelper has no AES key", async () => {
    const spy = vi.spyOn(LocalStorageHelper, "getAESKey").mockResolvedValue(undefined);

    const key = await AESKeyManager.getAESKey();

    expect(key).toBeUndefined();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("caches the AES key in memory across subsequent calls until cleared", async () => {
    const mockKey = await Encryption.generateAESKey();
    const spy = vi.spyOn(LocalStorageHelper, "getAESKey").mockResolvedValue(mockKey);

    const first = await AESKeyManager.getAESKey();
    const second = await AESKeyManager.getAESKey();

    expect(first).toBe(mockKey);
    expect(second).toBe(mockKey);
    expect(spy).toHaveBeenCalledTimes(1);

    AESKeyManager.clear();
    await AESKeyManager.getAESKey();
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
