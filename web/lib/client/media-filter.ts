// Media inbox (spec 05): GET /api/festivals/:id/media query, header counts.

import type { MediaStatus, MediaType } from "@/lib/types/db";

/**
 * The inbox lists every video, hidden ones included (no status filter: the API then returns all but
 * pending uploads), so a hidden clip stays in the grid, dimmed, and can be unhidden.
 */
export function inboxQuery(cursor?: string | null): string {
  const p = new URLSearchParams({ type: "video" });
  if (cursor) p.set("cursor", cursor);
  return p.toString();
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
