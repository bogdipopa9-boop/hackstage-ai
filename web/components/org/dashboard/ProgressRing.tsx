"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { JobStatus } from "@/lib/types/db";
import { isUnfinished } from "@/lib/client/job-status";
import { displayedProgress, elapsedSince, stageLabel } from "@/lib/client/job-progress";

export type RingJob = {
  status: JobStatus;
  progress: number | null;
  created_at: string;
  updated_at?: string | null;
};

const REDUCED = "(prefers-reduced-motion: reduce)";

function subscribeReduced(cb: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => typeof window.matchMedia === "function" && window.matchMedia(REDUCED).matches,
    () => false,
  );
}

/** Ring value + clock, one step per second; exactly 100 once the job is done. */
function useRingProgress(job: RingJob): { shown: number; now: number } {
  const reduced = useReducedMotion();
  const { status, progress, created_at, updated_at } = job;
  const [state, setState] = useState(() => {
    const now = Date.now();
    return { now, shown: displayedProgress({ status, progress, createdAt: created_at, updatedAt: updated_at, now, smooth: false }) };
  });

  useEffect(() => {
    if (!isUnfinished(status)) return;
    const step = () =>
      setState((s) => {
        const now = Date.now();
        return {
          now,
          shown: displayedProgress({ status, progress, createdAt: created_at, updatedAt: updated_at, now, lastShown: s.shown, smooth: !reduced }),
        };
      });
    const t = setInterval(step, 1000);
    return () => clearInterval(t);
  }, [status, progress, created_at, updated_at, reduced]);

  return { shown: status === "done" ? 100 : state.shown, now: state.now };
}

/**
 * Circle that fills clockwise from 12 o'clock while a video is made, with the elapsed time inside.
 * "lg" (featured slot) also shows the stage line inside; "sm" (rows) leaves it to the caller.
 */
export function ProgressRing({
  job,
  accent,
  title,
  size = "sm",
}: {
  job: RingJob;
  /** Festival accent (already readable on black). */
  accent: string;
  title: string;
  size?: "sm" | "lg";
}) {
  const { shown, now } = useRingProgress(job);
  const stage = stageLabel(job.status, job.progress);
  const lg = size === "lg";
  const stroke = lg ? 4 : 8;
  const r = 50 - stroke / 2;
  const c = 2 * Math.PI * r;

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={job.status === "done" ? "Ready" : `${stage}, ${Math.round(shown)}%`}
      aria-label={`${title}: making the video`}
      className={`relative shrink-0 ${lg ? "h-[168px] w-[168px] md:h-[200px] md:w-[200px]" : "h-11 w-11"}`}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#1F1F1F" strokeWidth={stroke} />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - shown / 100)}
          className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-1000 motion-safe:ease-linear"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center" aria-hidden="true">
        <span className={`font-bold tabular-nums text-white ${lg ? "text-[34px] leading-none md:text-[40px]" : "text-[11px]"}`}>
          {elapsedSince(job.created_at, now)}
        </span>
        {lg ? <span className="mt-2 max-w-[120px] text-[13px] leading-tight text-[#8A8A8A] md:max-w-[140px]">{stage}</span> : null}
      </div>
    </div>
  );
}

/**
 * True for a short moment after a job this view watched running turns done: the ring stays,
 * closed at 100%, before the finished video takes its place.
 */
export function useJustFinished(status: JobStatus, ms = 1100): boolean {
  const [watched, setWatched] = useState(isUnfinished(status));
  if (isUnfinished(status) && !watched) setWatched(true);
  const closing = watched && status === "done";
  useEffect(() => {
    if (!closing) return;
    const t = setTimeout(() => setWatched(false), ms);
    return () => clearTimeout(t);
  }, [closing, ms]);
  return closing;
}
