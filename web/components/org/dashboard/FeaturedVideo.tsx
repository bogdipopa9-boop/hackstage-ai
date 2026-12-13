"use client";

import { useState } from "react";
import type { JobWithOutputs, OutputItem } from "@/lib/client/video-jobs";
import { jobAspect, jobTitle } from "@/lib/client/job-status";
import { formatDuration } from "@/lib/client/format";
import { formatCount } from "@/lib/client/media-filter";
import { CARD, SECTION_LABEL } from "../styles";
import { CreditedStack } from "./CreditedStack";
import { OutputActions } from "./OutputActions";
import { Switch } from "./Switch";

function readyWhen(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Latest finished video (OrgDashboard featured card): player, title, format, actions, credits. */
export function FeaturedVideo({
  job,
  output,
  festivalName,
  onTogglePublic,
  className = "",
}: {
  className?: string;
  job: JobWithOutputs;
  output: OutputItem;
  festivalName: string;
  onTogglePublic: (output: OutputItem, next: boolean) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [toggleError, setToggleError] = useState(false);
  const title = jobTitle(job);
  const vertical = jobAspect(job) === "9:16";
  const facts = [
    vertical ? "Vertical 9:16" : "Horizontal 16:9",
    output.duration_s ? formatDuration(output.duration_s) : null,
    `from ${formatCount(job.media_ids.length)} clip${job.media_ids.length === 1 ? "" : "s"}`,
  ].filter(Boolean);

  return (
    <section className={`${CARD} flex flex-wrap gap-5 p-3 md:gap-7 md:p-5 ${className}`}>
      <div
        className={`relative shrink-0 overflow-hidden rounded-2xl bg-[#111] ${
          vertical ? "h-[206px] w-[116px] md:h-[390px] md:w-[220px]" : "aspect-video w-full max-w-[460px]"
        }`}
      >
        <video
          key={output.id}
          src={output.url}
          poster={output.thumbnail_url ?? undefined}
          controls
          playsInline
          preload="metadata"
          className="h-full w-full bg-black object-cover"
          aria-label={`${title} preview`}
        />
      </div>
      <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-4 md:gap-[18px]">
        <div className="flex items-center gap-2 text-[13px] font-semibold">
          <span className="h-2 w-2 rounded-full bg-white" />
          Ready · {readyWhen(job.updated_at)}
        </div>
        <div>
          <div className="text-[20px] font-bold leading-[1.2] md:text-[26px]">{title}</div>
          <div className="mt-1 text-sm text-[#8A8A8A]">{facts.join(" · ")}</div>
        </div>
        <OutputActions output={output} title={title} festivalName={festivalName} />
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>
            Show on your festival page
            <span className={`block text-xs ${toggleError ? "text-[#FF6F66]" : "text-[#8A8A8A]"}`} aria-live="polite">
              {toggleError ? "Couldn't save. Try again." : "Fans can watch it and share its public link"}
            </span>
          </span>
          <Switch
            checked={output.is_public}
            disabled={busy}
            label="Show on your festival page"
            onChange={async (next) => {
              setBusy(true);
              setToggleError(false);
              try {
                await onTogglePublic(output, next);
              } catch {
                setToggleError(true);
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        <div className="flex flex-col gap-2.5 border-t border-[#1F1F1F] pt-4">
          <div className={SECTION_LABEL}>
            CREDITED AT THE END · {formatCount(output.credited.length)} {output.credited.length === 1 ? "PERSON" : "PEOPLE"}
          </div>
          <CreditedStack credited={output.credited} />
        </div>
      </div>
    </section>
  );
}
