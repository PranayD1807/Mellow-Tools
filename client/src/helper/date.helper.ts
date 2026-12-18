/**
 * Format a Date (using its local calendar year/month/day) or YYYY-MM-DD / ISO string
 * into a UTC midnight ISO string (YYYY-MM-DDT00:00:00.000Z) so calendar dates
 * never shift across days due to timezone offsets.
 */
export const toUtcMidnightIso = (input: Date | string): string => {
  if (typeof input === "string") {
    const trimmed = input.trim();
    const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (ymdMatch) {
      return `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}T00:00:00.000Z`;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      const y = parsed.getUTCFullYear();
      const m = String(parsed.getUTCMonth() + 1).padStart(2, "0");
      const d = String(parsed.getUTCDate()).padStart(2, "0");
      return `${y}-${m}-${d}T00:00:00.000Z`;
    }
    return trimmed;
  }

  const y = input.getFullYear();
  const m = String(input.getMonth() + 1).padStart(2, "0");
  const d = String(input.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}T00:00:00.000Z`;
};

/**
 * Extract the YYYY-MM-DD key from a UTC ISO string or Date.
 */
export const getUtcDateKey = (input: Date | string): string => {
  if (typeof input === "string") {
    const ymdMatch = /^(\d{4}-\d{2}-\d{2})/.exec(input.trim());
    if (ymdMatch) return ymdMatch[1];
    const parsed = new Date(input);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
    return "";
  }
  const y = input.getFullYear();
  const m = String(input.getMonth() + 1).padStart(2, "0");
  const d = String(input.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

/**
 * Format a UTC ISO date string or YYYY-MM-DD key for human-readable display
 * in UTC so the calendar day never drifts.
 */
export const formatDiaryDate = (input: string): string => {
  const iso = toUtcMidnightIso(input);
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return input;
  return parsed.toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

export const getTodayDateKey = (): string => getUtcDateKey(new Date());
