// Trim is metadata only (Task 5b): the browser never cuts the file, it stores where the kept part
// starts and ends (seconds, 0.01 precision) and the engine applies it. Shared by client and server.

/** Smallest selection, as a fraction of the clip (V2Review: handles stay 0.1 of the clip apart). */
export const MIN_TRIM_FRACTION = 0.1;

export type Trim = { start: number; end: number };

/** Seconds rounded to 0.01. */
export function roundTrim(s: number): number {
  return Math.round(s * 100) / 100;
}

/** Server and client rule: 0 ≤ start < end ≤ duration (all finite). */
export function isValidTrim(start: number, end: number, duration: number): boolean {
  return [start, end, duration].every(Number.isFinite) && start >= 0 && start < end && end <= duration;
}

/**
 * Clamps a selection into the clip, keeping at least MIN_TRIM_FRACTION of it.
 * `moving` says which edge gave way when the two collide (default: end).
 */
export function clampTrim(t: Trim, duration: number, moving: "start" | "end" = "end"): Trim {
  const min = duration * MIN_TRIM_FRACTION;
  let start = Math.min(Math.max(0, t.start), duration - min);
  let end = Math.min(duration, Math.max(min, t.end));
  if (end - start < min) {
    if (moving === "start") start = end - min;
    else end = start + min;
  }
  return { start, end };
}

/** True when the selection keeps less than the whole clip (after 0.01 rounding). */
export function isTrimmed(t: Trim | null | undefined, duration: number | undefined): t is Trim {
  if (!t || !duration) return false;
  return roundTrim(t.start) > 0 || roundTrim(t.end) < roundTrim(duration);
}

/** Request fields for POST /api/submissions/:id/media: rounded, or null when untrimmed / invalid. */
export function trimFields(
  t: Trim | null | undefined,
  duration: number | undefined,
): { trim_start_s: number | null; trim_end_s: number | null } {
  if (!isTrimmed(t, duration)) return { trim_start_s: null, trim_end_s: null };
  const start = roundTrim(t.start);
  const end = roundTrim(t.end);
  if (!isValidTrim(start, end, roundTrim(duration!))) return { trim_start_s: null, trim_end_s: null };
  return { trim_start_s: start, trim_end_s: end };
}
