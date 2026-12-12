"use client";

import { useState } from "react";
import type { OutputItem } from "@/lib/data/outputs";
import { useOrigin } from "@/lib/client/origin";
import { copyText, shareLink, startDownload, videoFileName, withDownload } from "@/lib/client/share";
import { BTN, BTN_WHITE } from "../styles";
import { DownloadIcon, LinkIcon, ShareIcon } from "./icons";

/**
 * Download MP4 (signed URL with download=), Share (Web Share API with the URL, else copy), Copy link.
 * The link is the public /v/:id page when the video is on the festival page, else the file URL (1 h).
 */
export function OutputActions({
  output,
  title,
  festivalName,
  stacked = false,
}: {
  output: OutputItem;
  title: string;
  festivalName: string;
  stacked?: boolean;
}) {
  const origin = useOrigin();
  const [note, setNote] = useState<string | null>(null);
  const link = output.is_public && origin ? `${origin}/v/${output.id}` : output.url;
  const flash = (t: string) => {
    setNote(t);
    window.setTimeout(() => setNote(null), 2200);
  };

  const download = () => {
    const name = videoFileName(festivalName, title);
    startDownload(withDownload(output.url, name), name);
  };
  const share = async () => {
    const r = await shareLink({ title: `${festivalName} · ${title}`, url: link });
    if (r === "copied") flash(output.is_public ? "Link copied" : "Link copied (works for 1 hour)");
    if (r === "failed") flash("Couldn't share");
  };
  const copy = async () =>
    flash((await copyText(link)) ? (output.is_public ? "Link copied" : "Link copied (works for 1 hour)") : "Couldn't copy");

  return (
    <div className="flex flex-col gap-2">
      <div className={stacked ? "flex flex-col gap-2" : "flex flex-wrap gap-2.5"}>
        <button type="button" onClick={download} className={BTN_WHITE}>
          <DownloadIcon />
          Download MP4
        </button>
        <button type="button" onClick={share} className={BTN}>
          <ShareIcon />
          Share
        </button>
        <button type="button" onClick={copy} className={BTN}>
          <LinkIcon />
          Copy link
        </button>
      </div>
      <div aria-live="polite" className="min-h-[18px] text-[13px] text-[#8A8A8A]">
        {note}
      </div>
    </div>
  );
}
