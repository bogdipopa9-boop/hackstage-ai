"use client";

import { useEffect } from "react";
import type { FestivalMediaItem } from "@/lib/client/media-inbox";
import { Avatar } from "@/components/profile/Avatar";
import { CloseIcon } from "./icons";

/** Play on tap: full-screen video (or photo) with the contributor and the artist filmed. Escape or × closes. */
export function MediaLightbox({ item, onClose }: { item: FestivalMediaItem; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const name = item.contributor.display_name ?? "Someone";
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Clip from ${name}`}
      className="fixed inset-0 z-50 flex flex-col bg-black/95"
      onClick={onClose}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex min-w-0 items-center gap-2.5 text-sm">
          <Avatar url={item.contributor.avatar_url} name={name} size={30} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate">{name}</span>
            {item.artist ? (
              <span className="truncate text-xs text-[#8A8A8A]">Filmed: {item.artist.name}</span>
            ) : null}
          </span>
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1A1A1A] text-white"
        >
          <CloseIcon />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-4" onClick={(e) => e.stopPropagation()}>
        {item.type === "video" ? (
          <video src={item.url} controls autoPlay playsInline className="max-h-full max-w-full rounded-2xl bg-black" />
        ) : (
          <img src={item.url} alt={`Photo from ${name}`} className="max-h-full max-w-full rounded-2xl object-contain" />
        )}
      </div>
    </div>
  );
}
