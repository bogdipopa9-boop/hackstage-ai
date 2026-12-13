"use client";

import { useState } from "react";
import type { JobWithOutputs } from "@/lib/client/video-jobs";
import { jobFormatLine, jobRowState, jobTitle } from "@/lib/client/job-status";
import { startDownload, videoFileName, withDownload } from "@/lib/client/share";
import { stageLabel } from "@/lib/client/job-progress";
import { BTN } from "../styles";
import { ProgressRing, useJustFinished } from "./ProgressRing";

const FADE_IN = "motion-safe:transition-opacity motion-safe:duration-500 motion-safe:starting:opacity-0";

/** One job in "All videos": status per spec 05 (editing + %, ready + Download, waiting, failed + Retry). */
export function VideoRow({
  job,
  festivalName,
  accent,
  isNew,
  onRetry,
}: {
  job: JobWithOutputs;
  festivalName: string;
  /** Festival accent for the progress ring. */
  accent: string;
  isNew: boolean;
  onRetry: (jobId: string) => Promise<void>;
}) {
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState(false);
  const row = jobRowState(job);
  const title = jobTitle(job);
  const out = job.outputs[0];
  // Ring closes to 100% for a moment before the finished row takes its place.
  const closing = useJustFinished(job.status);
  const live = row.kind === "editing" || row.kind === "waiting" || closing;

  const thumb =
    row.kind === "ready" && out && !closing ? (
      out.thumbnail_url ? (
        <img src={out.thumbnail_url} alt="" className={`h-full w-full object-cover ${FADE_IN}`} />
      ) : (
        <video src={`${out.url}#t=0.5`} muted playsInline preload="metadata" className={`h-full w-full object-cover ${FADE_IN}`} aria-hidden="true" />
      )
    ) : live ? (
      <span className="h-2 w-2 rounded-full bg-white motion-safe:animate-pulse" />
    ) : null;

  return (
    <div className="flex items-center gap-3 border-t border-[#1F1F1F] py-3.5 md:gap-4">
      <div
        className={`flex h-12 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg md:h-11 md:w-[72px] ${
          row.kind === "failed" ? "border border-[#6D2722] bg-[#261512]" : "bg-[#141414]"
        }`}
      >
        {thumb}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 truncate text-[15px] font-semibold">
          <span className="truncate">{title}</span>
          {isNew ? <span className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-bold text-black">NEW</span> : null}
        </div>
        <div className={`truncate text-[13px] ${row.kind === "failed" ? "text-[#FF6F66]" : "text-[#8A8A8A]"}`}>
          {row.kind === "failed" ? (retryError ? "Retry didn't start. Try again." : row.label) : jobFormatLine(job)}
        </div>
      </div>
      <div className="flex w-[148px] shrink-0 justify-end md:w-[200px]">
        {live ? (
          <div className="flex w-full items-center justify-end gap-2.5">
            <span className="line-clamp-2 min-w-0 text-right text-xs leading-tight text-[#8A8A8A]">{closing ? "Ready" : stageLabel(job.status, job.progress)}</span>
            <ProgressRing job={job} accent={accent} title={title} />
          </div>
        ) : row.action === "download" && out ? (
          <button
            type="button"
            className={`${BTN} h-[34px] ${FADE_IN}`}
            onClick={() => {
              const name = videoFileName(festivalName, title);
              startDownload(withDownload(out.url, name), name);
            }}
          >
            Download
          </button>
        ) : row.action === "retry" ? (
          <button
            type="button"
            disabled={retrying}
            className={`${BTN} h-[34px]`}
            onClick={async () => {
              setRetrying(true);
              setRetryError(false);
              try {
                await onRetry(job.id);
              } catch {
                setRetryError(true);
              } finally {
                setRetrying(false);
              }
            }}
          >
            {retrying ? "Retrying…" : "Retry"}
          </button>
        ) : (
          <span className="text-xs text-[#8A8A8A]">{row.label}</span>
        )}
      </div>
    </div>
  );
}
