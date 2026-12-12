// Video job -> "All videos" row (spec 05: editing + progress %, ready + Download, waiting, failed + Retry).

import type { JobStatus, OutputKind } from "@/lib/types/db";
import { formatDuration } from "./format";

export type JobLike = {
  status: JobStatus;
  progress: number | null;
  error: string | null;
  kind: OutputKind;
  options?: Record<string, unknown> | null;
  outputs?: { duration_s: number | null }[];
};

export type RowState = {
  kind: "waiting" | "editing" | "ready" | "failed";
  label: string;
  /** 0..100 for the progress bar, null when no bar. */
  progress: number | null;
  action: "download" | "retry" | null;
};

const FINISHED: readonly JobStatus[] = ["done", "failed"];

export function isUnfinished(status: JobStatus): boolean {
  return !FINISHED.includes(status);
}

/** A 4xx while polling a job (gone, not yours, signed out) will not fix itself; 408/429 are worth retrying. */
export function stopsPolling(httpStatus: number): boolean {
  return httpStatus >= 400 && httpStatus < 500 && httpStatus !== 408 && httpStatus !== 429;
}

/** First sentence of the engine error, at most 80 characters. */
export function shortError(error: string | null): string {
  const text = (error ?? "").trim();
  if (!text) return "something went wrong";
  const first = text.split(/(?<=[.!?])\s/)[0].replace(/[.!?]$/, "");
  return first.length > 80 ? `${first.slice(0, 77)}…` : first.charAt(0).toLowerCase() + first.slice(1);
}

export function jobRowState(job: JobLike): RowState {
  switch (job.status) {
    case "queued":
    case "sent":
      return { kind: "waiting", label: "Waiting for the editor", progress: null, action: null };
    case "processing": {
      const p = job.progress === null ? null : Math.max(0, Math.min(100, Math.round(job.progress)));
      return {
        kind: "editing",
        label: p ? `Editing · ${p}%` : "Editing · picking the best clips",
        progress: p ?? 4,
        action: null,
      };
    }
    case "done":
      return {
        kind: "ready",
        label: "Ready",
        progress: null,
        action: (job.outputs?.length ?? 0) > 0 ? "download" : null,
      };
    case "failed":
      return { kind: "failed", label: `Failed · ${shortError(job.error)}`, progress: null, action: "retry" };
  }
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

/** Title from the modal answers (options.title), else by kind. */
export function jobTitle(job: Pick<JobLike, "kind" | "options">): string {
  return str(job.options?.title) ?? (job.kind === "aftermovie" ? "Aftermovie" : "Reel");
}

export function jobAspect(job: Pick<JobLike, "kind" | "options">): "9:16" | "16:9" {
  const a = str(job.options?.aspect);
  if (a === "9:16" || a === "16:9") return a;
  return job.kind === "aftermovie" ? "16:9" : "9:16";
}

/** "Vertical 9:16 · 0:45" (length from the output when ready, else the requested length). */
export function jobFormatLine(job: JobLike): string {
  const aspect = jobAspect(job);
  const parts = [aspect === "16:9" ? "Horizontal 16:9" : "Vertical 9:16"];
  const outLen = job.outputs?.[0]?.duration_s;
  const asked = typeof job.options?.length_s === "number" ? (job.options.length_s as number) : null;
  if (outLen) parts.push(formatDuration(outLen));
  else if (asked) parts.push(asked >= 120 ? `${asked / 60} min` : `${asked} s`);
  const vibe = str(job.options?.vibe);
  if (vibe && job.status !== "done") parts.push(vibe.charAt(0).toUpperCase() + vibe.slice(1));
  return parts.join(" · ");
}

/** "Alex M., Andrei P., Maria D. and 44 more". */
export function creditedNames(names: (string | null)[], show = 3): string {
  const list = names.filter((n): n is string => !!n && !!n.trim());
  if (list.length === 0) return "";
  const head = list.slice(0, show).join(", ");
  const rest = list.length - show;
  return rest > 0 ? `${head} and ${rest} more` : head;
}
