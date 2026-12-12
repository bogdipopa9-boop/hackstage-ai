"use client";

import { useState } from "react";
import type { FestivalMediaItem } from "@/lib/client/media-inbox";
import { formatDuration } from "@/lib/client/format";
import { Avatar } from "@/components/profile/Avatar";
import { PlayIcon } from "./icons";

/** One clip in the inbox grid: preview, artist label, length / Photo, "Hidden" badge, contributor, Hide / Unhide. */
export function InboxTile({
  item,
  onOpen,
  onToggleHidden,
}: {
  item: FestivalMediaItem;
  onOpen: () => void;
  onToggleHidden: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const hidden = item.status === "hidden";
  const name = item.contributor.display_name ?? "Someone";
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${item.type === "video" ? "Play clip" : "Open photo"} from ${name}${item.artist ? `, filmed: ${item.artist.name}` : ""}`}
        className="relative aspect-[9/14] overflow-hidden rounded-lg bg-[#111] md:aspect-auto md:h-[210px] md:rounded-[14px]"
      >
        {item.type === "video" ? (
          <video src={`${item.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" aria-hidden="true" />
        ) : (
          <img src={item.thumb_url ?? item.url} alt="" loading="lazy" className="h-full w-full object-cover" />
        )}
        {hidden ? (
          <>
            <span className="absolute inset-0 bg-black/55" />
            <span className="absolute bottom-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-[#BDBDBD]">
              Hidden
            </span>
          </>
        ) : null}
        {item.artist ? (
          <span
            title={`Filmed: ${item.artist.name}`}
            className="absolute left-2 top-2 max-w-[calc(100%-16px)] truncate rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold"
          >
            {item.artist.name}
          </span>
        ) : null}
        {item.type === "video" ? (
          <span className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90">
            <PlayIcon size={14} />
          </span>
        ) : null}
        <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold">
          {item.type === "video" ? formatDuration(item.duration_s) : "Photo"}
        </span>
      </button>
      <div className="flex min-w-0 items-center justify-between gap-2 text-[13px]">
        <span className="flex min-w-0 items-center gap-1.5">
          <Avatar url={item.contributor.avatar_url} name={name} size={20} className="hidden md:flex" />
          <span className="truncate">{name}</span>
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onToggleHidden();
            } catch {
              // the tile stays as it was
            } finally {
              setBusy(false);
            }
          }}
          className="shrink-0 py-1 text-xs text-[#8A8A8A] hover:text-white disabled:opacity-50"
        >
          {hidden ? "Unhide" : "Hide"}
        </button>
      </div>
    </div>
  );
}
