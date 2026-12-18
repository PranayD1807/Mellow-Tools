import { describe, expect, it } from "vitest";
import {
  formatDiaryDate,
  getUtcDateKey,
  toUtcMidnightIso,
} from "./date.helper";

describe("date.helper", () => {
  it("normalizes YYYY-MM-DD strings to UTC midnight ISO without shifting days", () => {
    expect(toUtcMidnightIso("2026-12-16")).toBe("2026-12-16T00:00:00.000Z");
  });

  it("normalizes ISO timestamps to UTC midnight ISO", () => {
    expect(toUtcMidnightIso("2026-12-16T23:59:59.000Z")).toBe(
      "2026-12-16T00:00:00.000Z"
    );
  });

  it("extracts YYYY-MM-DD date key cleanly", () => {
    expect(getUtcDateKey("2026-12-05T00:00:00.000Z")).toBe("2026-12-05");
    expect(getUtcDateKey("2026-12-05")).toBe("2026-12-05");
  });

  it("formats diary dates in UTC so calendar day never drifts", () => {
    expect(formatDiaryDate("2026-12-16T00:00:00.000Z")).toContain("Dec 16, 2026");
  });
});
