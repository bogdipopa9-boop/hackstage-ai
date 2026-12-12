import { isAllowedFestivalAsset } from "@/lib/api/paths";
import { createAdminClient } from "@/lib/supabase/admin";
import { listFolder, removeObjects } from "@/lib/storage";
import type { Festival } from "@/lib/types/db";

type FestivalFiles = Pick<Festival, "id" | "owner_id" | "cover_path" | "logo_path">;

export type FestivalStoragePlan = { media: string[]; outputs: string[]; covers: string[] };

const uniq = (paths: readonly (string | null | undefined)[]) => [...new Set(paths.filter((p): p is string => !!p))];

/**
 * Which stored files go when a festival is deleted (added 12 Dec at Razvan's request):
 * every clip fans sent, every rendered video + thumbnail (rows and stray files in its job folders),
 * and its cover + logo, unless the path is outside this festival's own upload folders or another
 * of the owner's festivals still shows the same file.
 */
export function festivalStoragePlan(input: {
  festival: FestivalFiles;
  mediaPaths: readonly string[];
  outputs: readonly { storage_path: string; thumbnail_path: string | null }[];
  outputStrays: readonly string[];
  /** cover_path / logo_path of the owner's other festivals. */
  keepCovers: readonly (string | null)[];
}): FestivalStoragePlan {
  const { festival: f } = input;
  const keep = new Set(input.keepCovers);
  return {
    media: uniq(input.mediaPaths),
    outputs: uniq([...input.outputs.flatMap((o) => [o.storage_path, o.thumbnail_path]), ...input.outputStrays]),
    covers: uniq([f.cover_path, f.logo_path]).filter(
      (p) => isAllowedFestivalAsset(p, f.owner_id, f.id) && !keep.has(p),
    ),
  };
}

const PAGE = 1000;

/** All clip paths of a festival (paged: PostgREST returns at most 1000 rows per request). */
async function mediaPaths(festivalId: string): Promise<string[]> {
  const db = createAdminClient();
  const out: string[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("media")
      .select("storage_path")
      .eq("festival_id", festivalId)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...(data ?? []).map((m) => m.storage_path as string));
    if (!data || data.length < PAGE) return out;
  }
}

/**
 * Deletes a festival for good: its files first (so a failure leaves the festival in place to retry,
 * never orphaned files), then the row. Submissions, media, video jobs and outputs cascade in the DB.
 */
export async function deleteFestival(festival: FestivalFiles): Promise<{ clips: number; videos: number }> {
  const db = createAdminClient();
  const [media, outputs, jobs, others] = await Promise.all([
    mediaPaths(festival.id),
    db.from("video_outputs").select("storage_path, thumbnail_path").eq("festival_id", festival.id),
    db.from("video_jobs").select("id").eq("festival_id", festival.id),
    db.from("festivals").select("cover_path, logo_path").eq("owner_id", festival.owner_id).neq("id", festival.id),
  ]);
  if (outputs.error) throw outputs.error;
  if (jobs.error) throw jobs.error;
  if (others.error) throw others.error;

  // A failed store can leave files in a job folder with no output row (lib/engine/callback.ts).
  const strays = await Promise.all((jobs.data ?? []).map((j) => listFolder("outputs", `${festival.id}/${j.id}`)));
  const plan = festivalStoragePlan({
    festival,
    mediaPaths: media,
    outputs: outputs.data ?? [],
    outputStrays: strays.flat(),
    keepCovers: (others.data ?? []).flatMap((o) => [o.cover_path, o.logo_path]),
  });

  await removeObjects("media", plan.media);
  await removeObjects("outputs", plan.outputs);
  await removeObjects("covers", plan.covers);

  const { error } = await db.from("festivals").delete().eq("id", festival.id).eq("owner_id", festival.owner_id);
  if (error) throw error;
  return { clips: plan.media.length, videos: (outputs.data ?? []).length };
}
