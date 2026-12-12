// Media inbox (spec 05): filter chips -> GET /api/festivals/:id/media query, header counts.

import type { MediaStatus, MediaType } from "@/lib/types/db";

export type InboxFilter = "all" | "videos" | "photos" | "hidden";

export const INBOX_FILTERS: readonly InboxFilter[] = ["all", "videos", "photos", "hidden"];

/**
 * The API filters on one status. "All / Videos / Photos" are the visible clips (status uploaded; the
 * dashboard never sets "approved"), "Hidden" is status hidden.
 */
export function filterToQuery(filter: InboxFilter, cursor?: string | null): string {
  const p = new URLSearchParams();
  p.set("status", filter === "hidden" ? "hidden" : "uploaded");
  if (filter === "videos") p.set("type", "video");
  if (filter === "photos") p.set("type", "image");
  if (cursor) p.set("cursor", cursor);
  return p.toString();
}

export function matchesFilter(item: { type: MediaType; status: MediaStatus }, filter: InboxFilter): boolean {
  if (filter === "hidden") return item.status === "hidden";
  if (item.status === "hidden" || item.status === "pending_upload") return false;
  if (filter === "videos") return item.type === "video";
  if (filter === "photos") return item.type === "image";
  return true;
}

export type MediaStats = {
  /** Visible clips (not hidden). */
  total: number;
  contributors: number;
  newToday: number;
  videos: number;
  photos: number;
  hidden: number;
};

export const EMPTY_STATS: MediaStats = { total: 0, contributors: 0, newToday: 0, videos: 0, photos: 0, hidden: 0 };

/** Counts from media rows (pending uploads ignored). `today` is YYYY-MM-DD (UTC). */
export function summarizeMedia(
  rows: { type: MediaType; status: MediaStatus; contributor_id: string; created_at: string }[],
  today: string,
): MediaStats {
  const s = { ...EMPTY_STATS };
  const people = new Set<string>();
  for (const r of rows) {
    if (r.status === "pending_upload") continue;
    if (r.status === "hidden") {
      s.hidden++;
      continue;
    }
    s.total++;
    people.add(r.contributor_id);
    if (r.type === "video") s.videos++;
    else s.photos++;
    if (r.created_at.slice(0, 10) === today) s.newToday++;
  }
  s.contributors = people.size;
  return s;
}

/** Local count update after hide/unhide (contributors and "new today" stay as loaded). */
export function applyStatusChange(stats: MediaStats, type: MediaType, from: MediaStatus, to: MediaStatus): MediaStats {
  const wasHidden = from === "hidden";
  const isHidden = to === "hidden";
  if (wasHidden === isHidden) return stats;
  const d = isHidden ? -1 : 1;
  return {
    ...stats,
    total: Math.max(0, stats.total + d),
    videos: type === "video" ? Math.max(0, stats.videos + d) : stats.videos,
    photos: type === "image" ? Math.max(0, stats.photos + d) : stats.photos,
    hidden: Math.max(0, stats.hidden - d),
  };
}

/** "1,284". */
export function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}
