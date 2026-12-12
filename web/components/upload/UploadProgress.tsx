"use client";

import type { UploadFile } from "@/lib/client/upload";
import { overallProgress } from "@/lib/client/upload-queue";
import { clips } from "@/lib/client/format";
import { FileThumb } from "./FileThumb";

const stateLabel = (f: UploadFile) => {
  if (f.status === "done") return "Done";
  if (f.status === "failed") return "Failed";
  if (f.status === "waiting") return "Waiting";
  if (f.status === "queued" && f.progress === 0) return "Queued";
  return `${Math.round(f.progress * 100)}%`;
};

/** BPUploading: big %, one bar per file, "keep the app open". */
export function UploadProgress({
  files,
  finished,
  onContinue,
}: {
  files: UploadFile[];
  /** The batch is confirmed with /complete. */
  finished: boolean;
  onContinue: () => void;
}) {
  const pct = Math.round(overallProgress(files) * 100);
  const allDone = finished && files.length > 0 && files.every((f) => f.status === "done");
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col bg-black px-5 pb-[max(40px,calc(var(--safe-bottom)+16px))] pt-[calc(var(--top)+56px)] text-white">
      <div className="fest-heading text-[96px] leading-[0.84] tabular-nums">{pct}%</div>
      <h1 className="fest-heading m-0 mt-3.5 text-[44px] leading-[0.88]">{allDone ? "All sent." : "Sending your clips"}</h1>
      <p className="m-0 mt-3 text-[15px] leading-[1.45] text-white/75">Keep the app open. On mobile data this can take a minute.</p>
      <div className="mt-8 flex flex-col gap-4">
        {files.map((f) => (
          <div key={f.key} className="flex items-center gap-3">
            <FileThumb url={f.previewUrl} type={f.type} />
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-3 text-sm">
                <span className="truncate font-semibold">{f.name}</span>
                <span className={`shrink-0 text-[13px] tabular-nums ${f.status === "failed" ? "text-[#FF6F66]" : "text-[#8A8A8A]"}`}>
                  {stateLabel(f)}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-[3px] bg-[#1F1F1F]">
                <div
                  className="h-1.5 rounded-[3px] bg-fest-primary transition-[width] duration-200"
                  style={{ width: `${Math.round(f.progress * 100)}%` }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-auto pt-8">
        {allDone ? (
          <button
            type="button"
            onClick={onContinue}
            className="h-[52px] w-full rounded-fest-btn bg-fest-primary text-sm font-extrabold uppercase tracking-[0.05em] text-fest-on-primary focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
          >
            Continue
          </button>
        ) : (
          <div className="flex h-[52px] items-center justify-center rounded-fest-btn border border-[#1F1F1F] bg-[#0C0C0C] text-sm font-extrabold uppercase tracking-[0.05em] text-[#8A8A8A]">
            Sending {clips(files.filter((f) => f.status !== "done").length)}…
          </div>
        )}
      </div>
    </div>
  );
}
