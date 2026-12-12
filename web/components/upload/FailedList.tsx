"use client";

import type { UploadFile } from "@/lib/client/upload";
import { clips } from "@/lib/client/format";
import { FileThumb } from "./FileThumb";

/** Some files failed after retries (States "upload failed"): Retry or Skip. */
export function FailedList({
  files,
  error,
  fatal = false,
  onRetry,
  onSkip,
}: {
  files: UploadFile[];
  error: string | null;
  /** The server said no for good (e.g. uploads closed): show why, no Retry. */
  fatal?: boolean;
  onRetry: () => void;
  onSkip: () => void;
}) {
  const failed = files.filter((f) => f.status === "failed");
  const sent = files.filter((f) => f.status === "done").length;
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col bg-black px-5 pb-[max(40px,calc(var(--safe-bottom)+16px))] pt-[calc(var(--top)+56px)] text-white">
      <h1 className="fest-heading m-0 text-[52px]">
        {clips(failed.length)} didn&apos;t <span className="text-[#FF6F66]">send</span>
      </h1>
      <p className="m-0 mt-3 text-[15px] leading-[1.45] text-white/70">
        {sent} of {files.length} are in.{" "}
        {fatal && error
          ? error
          : error && sent === 0
            ? "We couldn't reach the server."
            : "The connection dropped on the rest."}
      </p>
      <div className="mt-[30px] flex flex-col gap-3.5">
        {files.map((f) =>
          f.status === "failed" ? (
            <div key={f.key} className="-mx-2.5 flex items-center gap-3 rounded-2xl border border-[#6D2722] bg-[#261512] p-2.5">
              <FileThumb url={f.previewUrl} type={f.type} />
              <div className="flex-1 truncate text-[13px] font-extrabold uppercase">{f.name}</div>
              <span className="text-[13px] font-extrabold text-[#FF6F66]">FAILED</span>
            </div>
          ) : (
            <div key={f.key} className="flex items-center gap-3">
              <FileThumb url={f.previewUrl} type={f.type} />
              <div className="flex-1 truncate text-[13px] font-extrabold uppercase">{f.name}</div>
              <span className="text-[13px] font-extrabold text-[#8A8A8A]">SENT</span>
            </div>
          ),
        )}
      </div>
      <div className="mt-auto flex flex-col gap-3 pt-8">
        {!fatal ? (
          <button
            type="button"
            onClick={onRetry}
            className="h-[52px] rounded-fest-btn bg-fest-primary text-sm font-extrabold uppercase tracking-[0.05em] text-fest-on-primary focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
          >
            Retry {clips(failed.length)}
          </button>
        ) : null}
        <button type="button" onClick={onSkip} className="p-2 text-[15px] font-semibold">
          {fatal ? "OK" : `Skip ${failed.length === 1 ? "it" : "them"}`}
        </button>
      </div>
    </div>
  );
}
