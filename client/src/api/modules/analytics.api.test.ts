import { beforeEach, describe, expect, it, vi } from "vitest";
import publicClient from "@/api/client/public.client";
import analyticsApi, {
  getOrCreateSessionId,
  getOrCreateVisitorId,
  resetTrackingGuardForTests,
} from "./analytics.api";
import LocalStorageConstants from "@/constants/localStorage.constants";
import { LocalStorageHelper } from "@/helper/localStorage.helper";

describe("analyticsApi", () => {
  beforeEach(() => {
    localStorage.clear();
    resetTrackingGuardForTests();
    vi.restoreAllMocks();
  });

  it("persists visitorId across calls", () => {
    const first = getOrCreateVisitorId();
    const second = getOrCreateVisitorId();

    expect(first).toBeTruthy();
    expect(second).toBe(first);
    expect(localStorage.getItem(LocalStorageConstants.VISITOR_ID)).toBe(first);
  });

  it("reuses sessionId within 30 minutes and rotates after timeout", () => {
    const base = 1_700_000_000_000;
    const s1 = getOrCreateSessionId(base);
    const s2 = getOrCreateSessionId(base + 10 * 60 * 1000);
    expect(s2).toBe(s1);

    const s3 = getOrCreateSessionId(base + 45 * 60 * 1000);
    expect(s3).not.toBe(s1);
  });

  it("sends only one tracking request per page load", async () => {
    const postSpy = vi.spyOn(publicClient, "post").mockResolvedValue({ data: { status: "success" } });

    await analyticsApi.trackVisit();
    await analyticsApi.trackVisit();

    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(postSpy).toHaveBeenCalledWith(
      "analytics/track",
      expect.objectContaining({
        visitorId: expect.any(String),
        sessionId: expect.any(String),
      })
    );
  });

  it("maintains session on activity and tracks a new session after inactivity timeout", async () => {
    const postSpy = vi.spyOn(publicClient, "post").mockResolvedValue({ data: { status: "success" } });
    const base = Date.now();

    vi.setSystemTime(base);
    await analyticsApi.trackVisit();
    const initialSession = localStorage.getItem(LocalStorageConstants.SESSION_ID);

    // Activity at +20m refreshes SESSION_LAST_ACTIVE without posting a new session
    await analyticsApi.touchSession(base + 20 * 60 * 1000);
    expect(localStorage.getItem(LocalStorageConstants.SESSION_ID)).toBe(initialSession);
    expect(postSpy).toHaveBeenCalledTimes(1);

    // Activity at +45m is only 25m after the last activity, so session stays active
    await analyticsApi.touchSession(base + 45 * 60 * 1000);
    expect(localStorage.getItem(LocalStorageConstants.SESSION_ID)).toBe(initialSession);
    expect(postSpy).toHaveBeenCalledTimes(1);

    // Activity at +90m exceeds 30m timeout, so a new session starts and is tracked
    await analyticsApi.touchSession(base + 90 * 60 * 1000);
    expect(localStorage.getItem(LocalStorageConstants.SESSION_ID)).not.toBe(initialSession);
    expect(postSpy).toHaveBeenCalledTimes(2);

    vi.useRealTimers();
  });

  it("retains throttled activity timestamp so boundary clicks do not expire the session", async () => {
    vi.useFakeTimers();
    const postSpy = vi.spyOn(publicClient, "post").mockResolvedValue({ data: { status: "success" } });
    const base = 1_700_000_000_000;

    vi.setSystemTime(base);
    await analyticsApi.trackVisit();
    const initialSession = localStorage.getItem(LocalStorageConstants.SESSION_ID);

    // Activity at 0:59 falls within the 1-minute throttle window and should still be retained
    await analyticsApi.touchSession(base + 59 * 1000);

    // Activity at 30:01 is only 29m02s after 0:59, so session must stay active
    await analyticsApi.touchSession(base + 30 * 60 * 1000 + 1000);
    expect(localStorage.getItem(LocalStorageConstants.SESSION_ID)).toBe(initialSession);
    expect(postSpy).toHaveBeenCalledTimes(1);

    vi.useRealTimers();
  });

  it("preserves visitor and session tracking keys during logout", () => {
    localStorage.setItem(LocalStorageConstants.USER, "{}");
    localStorage.setItem(LocalStorageConstants.JWT_TOKEN, "jwt");
    localStorage.setItem(LocalStorageConstants.REFRESH_TOKEN, "refresh");
    localStorage.setItem(LocalStorageConstants.AES_REFRESH_TOKEN, "aes-refresh");
    localStorage.setItem(LocalStorageConstants.ENCRYPTED_AES_KEY_WITH_REFRESH_TOKEN, "enc-aes");
    localStorage.setItem(LocalStorageConstants.VISITOR_ID, "vid-123");
    localStorage.setItem(LocalStorageConstants.SESSION_ID, "sid-456");
    localStorage.setItem(LocalStorageConstants.SESSION_LAST_ACTIVE, "1700000000000");

    LocalStorageHelper.logoutUser();

    expect(localStorage.getItem(LocalStorageConstants.USER)).toBeNull();
    expect(localStorage.getItem(LocalStorageConstants.JWT_TOKEN)).toBeNull();
    expect(localStorage.getItem(LocalStorageConstants.REFRESH_TOKEN)).toBeNull();
    expect(localStorage.getItem(LocalStorageConstants.AES_REFRESH_TOKEN)).toBeNull();
    expect(localStorage.getItem(LocalStorageConstants.ENCRYPTED_AES_KEY_WITH_REFRESH_TOKEN)).toBeNull();
    expect(localStorage.getItem(LocalStorageConstants.VISITOR_ID)).toBe("vid-123");
    expect(localStorage.getItem(LocalStorageConstants.SESSION_ID)).toBe("sid-456");
    expect(localStorage.getItem(LocalStorageConstants.SESSION_LAST_ACTIVE)).toBe("1700000000000");
  });
});
