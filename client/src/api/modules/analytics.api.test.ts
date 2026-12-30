import { beforeEach, describe, expect, it, vi } from "vitest";
import publicClient from "@/api/client/public.client";
import analyticsApi, {
  getOrCreateSessionId,
  getOrCreateVisitorId,
  resetTrackingGuardForTests,
} from "./analytics.api";
import LocalStorageConstants from "@/constants/localStorage.constants";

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
});
