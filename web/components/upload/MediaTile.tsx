"use client";

import { issueLabel, type MediaIssue } from "@/lib/client/media-store";
import { formatDuration } from "@/lib/client/format";

/** Submit thumbnail: remove ×, duration badge, red outline + reason when over a limit. */
export function MediaTile({
  url,
  type,
  duration,
  issue,
  onRemove,
}: {
  url: string;
  type: "video" | "image" | null;
  duration?: number;
  issue: MediaIssue | null;
  onRemove: () => void;
}) {
  return (
    <div
      className="relative h-[150px] overflow-hidden rounded-fest-v2 bg-[#111]"
      style={issue ? { boxShadow: "inset 0 0 0 2px #FF6F66" } : undefined}
    >
      {type === "video" ? (
        <video src={`${url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" style={{ opacity: issue ? 0.4 : 1 }} />
      ) : (
        <img src={url} alt="" className="h-full w-full object-cover" style={{ opacity: issue ? 0.4 : 1 }} />
      )}
      <button
        type="button"
        aria-label="Remove"
        onClick={onRemove}
        className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/65"
      >
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      {type === "video" || issue ? (
        <span
          className="absolute bottom-[7px] left-2 text-xs font-extrabold uppercase drop-shadow"
          style={{ color: issue ? "#FF6F66" : "#fff" }}
        >
          {type === "video" ? formatDuration(duration) : ""}
          {issue ? `${type === "video" ? " · " : ""}${issueLabel(issue)}` : ""}
        </span>
      ) : null}
    </div>
  );
}
