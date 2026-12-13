// What the progress ring shows for a video job: the engine's real progress, eased, plus a slow
// creep between server updates so it never stands still, capped at 95 until the job is done.

import type { JobStatus } from "@/lib/types/db";

/** Highest value an unfinished job may show: the last bit only fills when the video exists. */
export const MAX_UNFINISHED = 95;

/** Real engine milestones: 10 = clips downloaded, 40 = edit planned, ~90 = render nearly done. */
const MILESTONES = [10, 40, 90, MAX_UNFINISHED] as const;
/** How far past the server value the creep may reach (it never quite gets there). */
const CREEP_HEADROOM = 12;
/** Seconds for the creep to cover about 63% of its headroom. */
const CREEP_SECONDS = 25;
/** Share of the remaining gap closed per step (one step per second). */
const EASE = 0.3;
/** Smallest forward step while there is honest room left, so the ring never stands still. */
const MIN_STEP = 0.15;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const time = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : null;
};

export type ProgressInput = {
  status: JobStatus;
  progress: number | null;
  createdAt: string;
  /** Last server update; the creep counts from here (falls back to createdAt). */
  updatedAt?: string | null;
  now: number;
  /** Value shown on the previous step; the result never goes below it. */
  lastShown?: number | null;
  /** false (reduced motion, first paint): jump to the target instead of easing toward it. */
  smooth?: boolean;
};

const serverValue = (status: JobStatus, progress: number | null) =>
  status === "processing" ? clamp(progress ?? 0, 0, MAX_UNFINISHED) : 0;

/** Highest value the creep may reach before the server reports more: below the next milestone. */
export function creepCeiling(status: JobStatus, progress: number | null): number {
  const server = serverValue(status, progress);
  const next = MILESTONES.find((m) => m > server) ?? MAX_UNFINISHED;
  return Math.min(next, server + CREEP_HEADROOM, MAX_UNFINISHED);
}

/** Where the ring is heading right now: server value plus the time-based creep, at most 95. */
export function targetProgress({ status, progress, createdAt, updatedAt, now }: ProgressInput): number {
  if (status === "done") return 100;
  const server = serverValue(status, progress);
  const ceiling = creepCeiling(status, progress);
  const since = Math.max(0, (now - (time(updatedAt) ?? time(createdAt) ?? now)) / 1000);
  const creep = (ceiling - server) * 0.9 * (1 - Math.exp(-since / CREEP_SECONDS));
  return clamp(server + creep, 0, MAX_UNFINISHED);
}

/**
 * The value to draw: exactly 100 when done; otherwise eased toward the target, never below the
 * previous value, always within 0..95.
 */
export function displayedProgress(input: ProgressInput): number {
  if (input.status === "done") return 100;
  const target = targetProgress(input);
  const last = clamp(input.lastShown ?? 0, 0, MAX_UNFINISHED);
  const eased = input.smooth === false ? target : last + (target - last) * EASE;
  // Keep creeping even when a new stage resets the creep clock, but never past the honest ceiling.
  const nudge = Math.min(last + MIN_STEP, creepCeiling(input.status, input.progress) - 0.5);
  return clamp(Math.max(last, eased, nudge), 0, MAX_UNFINISHED);
}

/** One short line that follows the real stage of the job. */
export function stageLabel(status: JobStatus, progress: number | null): string {
  switch (status) {
    case "queued":
    case "sent":
      return "Waiting for the editor";
    case "done":
      return "Ready";
    case "failed":
      return "Didn't finish";
    case "processing": {
      const p = progress ?? 0;
      if (p < 10) return "Collecting the clips";
      if (p < 40) return "Planning the cut";
      if (p < 85) return "Rendering";
      return "Almost there";
    }
  }
}

/** Elapsed time as m:ss (never negative). */
export function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Elapsed since the job was created, as m:ss. */
export function elapsedSince(createdAt: string, now: number): string {
  const t = time(createdAt);
  return formatElapsed(t === null ? 0 : now - t);
}
