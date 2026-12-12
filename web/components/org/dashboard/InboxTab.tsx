"use client";

import { useState } from "react";
import { useMediaInbox, type FestivalMediaItem } from "@/lib/client/media-inbox";
import { formatCount, type MediaStats } from "@/lib/client/media-filter";
import type { MediaStatus, MediaType } from "@/lib/types/db";
import { BTN } from "../styles";
import { InboxTile } from "./InboxTile";
import { MediaLightbox } from "./MediaLightbox";

/** Media inbox (spec 05): header counts, grid of every video (hidden ones dimmed), hide/unhide, play on tap. */
export function InboxTab({
  festivalId,
  stats,
  onStatusChange,
}: {
  festivalId: string;
  stats: MediaStats;
  onStatusChange: (type: MediaType, from: MediaStatus, to: MediaStatus) => void;
}) {
  const inbox = useMediaInbox(festivalId);
  const [open, setOpen] = useState<FestivalMediaItem | null>(null);

  const toggle = async (item: FestivalMediaItem) => {
    const next = item.status === "hidden" ? "uploaded" : "hidden";
    const from = await inbox.setMediaStatus(item, next);
    onStatusChange(item.type, from, next);
  };

  return (
    <div className="flex flex-col gap-5 md:gap-[22px]">
      <div>
        <h1 className="m-0 text-[28px] font-bold md:text-[30px]">Media inbox</h1>
        <div className="mt-1 hidden text-sm text-[#8A8A8A] md:block">
          {formatCount(stats.total)} clip{stats.total === 1 ? "" : "s"} from {formatCount(stats.contributors)}{" "}
          {stats.contributors === 1 ? "person" : "people"} · {formatCount(stats.newToday)} new today
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 md:hidden">
        {[
          { n: formatCount(stats.total), l: "clips" },
          { n: formatCount(stats.contributors), l: "fans" },
          { n: `+${formatCount(stats.newToday)}`, l: "today" },
        ].map((c) => (
          <div key={c.l} className="rounded-[18px] border border-[#1F1F1F] bg-[#0C0C0C] p-3">
            <div className="text-xl font-bold">{c.n}</div>
            <div className="text-xs text-[#8A8A8A]">{c.l}</div>
          </div>
        ))}
      </div>
      {inbox.status === "loading" ? (
        <div className="grid grid-cols-3 gap-1 md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] md:gap-3.5" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="aspect-[9/14] animate-pulse rounded-lg bg-[#111] md:aspect-auto md:h-[210px] md:rounded-[14px]" />
          ))}
        </div>
      ) : inbox.status === "error" ? (
        <p className="m-0 text-sm text-[#8A8A8A]">Couldn&rsquo;t load clips. Refresh to try again.</p>
      ) : inbox.items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#2A2A2A] p-8 text-sm text-[#8A8A8A]">
          No videos here yet. Share your festival link to get the crowd filming.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-x-1 gap-y-3 md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] md:gap-3.5">
            {inbox.items.map((item) => (
              <InboxTile key={item.id} item={item} onOpen={() => setOpen(item)} onToggleHidden={() => toggle(item)} />
            ))}
          </div>
          {inbox.cursor ? (
            <button type="button" onClick={inbox.loadMore} disabled={inbox.status === "more"} className={`${BTN} self-center`}>
              {inbox.status === "more" ? "Loading…" : "Load more"}
            </button>
          ) : null}
        </>
      )}
      {open ? <MediaLightbox item={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
