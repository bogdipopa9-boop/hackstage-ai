import type { CreditedVideo, MySubmissionGroup } from "@/lib/data/me";
import { isDemoMode } from "@/lib/demo/festivals";
import { api } from "./api";
import { formatDuration } from "./format";

/** The body of GET /api/me/submissions. */
export type Mine = { festivals: MySubmissionGroup[]; credited_videos: CreditedVideo[] };

export const EMPTY_MINE: Mine = { festivals: [], credited_videos: [] };

/** One row on /me/notifications. The only kind today: a public video that credits this fan. */
export type NotificationItem = {
  id: string;
  href: string;
  festivalName: string;
  /** "Reel" / "Aftermovie" */
  kindLabel: string;
  /** "Your clip is in the video · 0:42" */
  line: string;
  thumbnailUrl: string | null;
};

/**
 * Credited videos -> list items, in the API's order (newest first: the query sorts video_outputs by
 * created_at descending). The festival name comes from the fan's own submission groups; a festival the
 * fan no longer has clips at (clips removed) falls back to a neutral name.
 */
export function buildNotifications(mine: Mine): NotificationItem[] {
  const names = new Map(mine.festivals.map((g) => [g.festival.id, g.festival.name]));
  return mine.credited_videos.map((v) => ({
    id: v.id,
    href: `/v/${v.id}`,
    festivalName: names.get(v.festival_id) ?? "A festival",
    kindLabel: v.kind === "reel" ? "Reel" : "Aftermovie",
    line: `Your clip is in the video${v.duration_s ? ` · ${formatDuration(v.duration_s)}` : ""}`,
    thumbnailUrl: v.thumbnail_url,
  }));
}

/** Ids in `ids` that are not in `seen`, in the order of `ids`, without repeats. */
export function unreadIds(ids: readonly string[], seen: readonly string[]): string[] {
  const known = new Set(seen);
  const out: string[] = [];
  for (const id of ids) {
    if (known.has(id)) continue;
    known.add(id);
    out.push(id);
  }
  return out;
}

/** Seen set after opening the list: newly seen ids first, then the older ones, no repeats, at most `max`. */
export function mergeSeen(seen: readonly string[], ids: readonly string[], max = 200): string[] {
  return [...new Set([...ids, ...seen])].slice(0, max);
}

/** Stored value -> list of ids; anything unexpected reads as "nothing seen". */
export function parseSeen(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

// Browser-only helpers below (localStorage may be missing or throw in private mode).

const seenKey = (userId: string) => `crowdcut-seen-videos:${userId}`;

export function readSeen(userId: string): string[] {
  try {
    return parseSeen(localStorage.getItem(seenKey(userId)));
  } catch {
    return [];
  }
}

/** Marks `ids` as seen for this profile; returns the ids that were unread before. */
export function markSeen(userId: string, ids: readonly string[]): string[] {
  const seen = readSeen(userId);
  const unread = unreadIds(ids, seen);
  if (unread.length > 0) {
    try {
      localStorage.setItem(seenKey(userId), JSON.stringify(mergeSeen(seen, ids)));
    } catch {
      // private mode / full storage: the dot just stays
    }
  }
  return unread;
}

let cached: { userId: string; at: number; data: Mine } | null = null;

/**
 * GET /api/me/submissions for this profile. Demo mode has no database: empty, no request.
 * `maxAgeMs` lets the home bell reuse a recent answer instead of asking again on every visit to `/`.
 */
export async function fetchMine(userId: string, maxAgeMs = 0): Promise<Mine> {
  if (isDemoMode()) return EMPTY_MINE;
  if (cached && cached.userId === userId && Date.now() - cached.at < maxAgeMs) return cached.data;
  const data = await api<Mine>("/api/me/submissions");
  cached = { userId, at: Date.now(), data };
  return data;
}
