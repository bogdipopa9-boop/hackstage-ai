import { isDemoMode } from "@/lib/demo/festivals";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicUrl, signedUrl } from "@/lib/storage";
import type { Media, MediaStatus, MediaType, Profile } from "@/lib/types/db";
import { encodeCursor, parseCursor } from "./cursor";

export const MEDIA_PAGE_SIZE = 50;

export type FestivalMediaItem = {
  id: string;
  type: MediaType;
  thumb_url: string | null;
  url: string;
  duration_s: number | null;
  contributor: { id: string; display_name: string | null; avatar_url: string | null };
  /** Who the clip shows, as chosen by the fan (name copied at upload); null = not sure. */
  artist: { id: string | null; name: string } | null;
  created_at: string;
  status: MediaStatus;
};

export type MediaFilters = {
  status?: MediaStatus;
  type?: MediaType;
  cursor?: string | null;
  limit?: number;
};

/** Owner view of a festival's media, newest first, keyset-paginated on (created_at, id). Caller must have verified ownership. */
export async function listFestivalMedia(
  festivalId: string,
  filters: MediaFilters = {},
): Promise<{ items: FestivalMediaItem[]; next_cursor: string | null }> {
  if (isDemoMode()) return { items: [], next_cursor: null }; // demo festivals have no clips
  const limit = filters.limit ?? MEDIA_PAGE_SIZE;
  const db = createAdminClient();
  let q = db.from("media").select("*").eq("festival_id", festivalId);
  // pending_upload rows are never useful to the owner unless explicitly asked for.
  q = filters.status ? q.eq("status", filters.status) : q.neq("status", "pending_upload");
  if (filters.type) q = q.eq("type", filters.type);
  const cursor = parseCursor(filters.cursor);
  if (cursor) {
    q = q.or(
      `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`,
    );
  }
  const { data, error } = await q
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);
  if (error) throw error;
  const rows = (data ?? []) as Media[];
  const page = rows.slice(0, limit);

  const ids = [...new Set(page.map((m) => m.contributor_id))];
  const pRes = ids.length
    ? await db.from("profiles").select("id, display_name, avatar_path").in("id", ids)
    : { data: [], error: null };
  if (pRes.error) throw pRes.error;
  const profiles = new Map(
    ((pRes.data ?? []) as Pick<Profile, "id" | "display_name" | "avatar_path">[]).map((p) => [p.id, p]),
  );

  const items = await Promise.all(
    page.map(async (m): Promise<FestivalMediaItem> => {
      const url = await signedUrl("media", m.storage_path, 3600);
      const p = profiles.get(m.contributor_id);
      return {
        id: m.id,
        type: m.type,
        thumb_url: m.type === "image" ? url : null,
        url,
        duration_s: m.duration_s,
        contributor: {
          id: m.contributor_id,
          display_name: p?.display_name ?? null,
          avatar_url: p?.avatar_path ? publicUrl("avatars", p.avatar_path) : null,
        },
        artist: m.artist_name ? { id: m.artist_id ?? null, name: m.artist_name } : null,
        created_at: m.created_at,
        status: m.status,
      };
    }),
  );
  const last = page[page.length - 1];
  const next_cursor =
    rows.length > limit && last ? encodeCursor({ createdAt: last.created_at, id: last.id }) : null;
  return { items, next_cursor };
}
