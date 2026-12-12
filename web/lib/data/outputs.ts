import { isDemoMode } from "@/lib/demo/festivals";
import { creditedAs } from "@/lib/fan-settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicUrl, signedUrl } from "@/lib/storage";
import type { Festival, OutputKind, Profile, VideoOutput } from "@/lib/types/db";

export type Credited = { display_name: string | null; avatar_url: string | null };

export type OutputItem = {
  id: string;
  job_id: string;
  kind: OutputKind;
  url: string;
  thumbnail_url: string | null;
  duration_s: number | null;
  credited: Credited[];
  is_public: boolean;
  created_at: string;
};

export type PublicItem = Omit<OutputItem, "is_public" | "job_id">;

export type PublicOutput = PublicItem & {
  festival: { id: string; slug: string; name: string };
};

const HOUR = 3600;

function toPublicItem(i: OutputItem): PublicItem {
  return {
    id: i.id,
    kind: i.kind,
    url: i.url,
    thumbnail_url: i.thumbnail_url,
    duration_s: i.duration_s,
    credited: i.credited,
    created_at: i.created_at,
  };
}

async function creditedMap(rows: VideoOutput[]): Promise<Map<string, Credited>> {
  const ids = [...new Set(rows.flatMap((r) => r.credited_ids))];
  const map = new Map<string, Credited>();
  if (ids.length === 0) return map;
  // "*" rather than a column list: credit_name / credit_photo (0008) read as "shown" until that migration runs.
  const { data, error } = await createAdminClient().from("profiles").select("*").in("id", ids);
  if (error) throw error;
  for (const p of (data ?? []) as Profile[]) {
    // "Show my name" / "Show my photo" off (/me/settings): "a fan", no picture.
    const shown = creditedAs(p);
    map.set(p.id, {
      display_name: shown.display_name,
      avatar_url: shown.avatar_path ? publicUrl("avatars", shown.avatar_path) : null,
    });
  }
  return map;
}

async function toItems(rows: VideoOutput[]): Promise<OutputItem[]> {
  const credited = await creditedMap(rows);
  return Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      job_id: r.job_id,
      kind: r.kind,
      url: await signedUrl("outputs", r.storage_path, HOUR),
      thumbnail_url: r.thumbnail_path ? await signedUrl("outputs", r.thumbnail_path, HOUR) : null,
      duration_s: r.duration_s === null ? null : Number(r.duration_s),
      credited: r.credited_ids.flatMap((id) => {
        const c = credited.get(id);
        return c ? [c] : [];
      }),
      is_public: r.is_public,
      created_at: r.created_at,
    })),
  );
}

/** Owner view. Caller must have verified ownership. */
export async function listFestivalOutputs(festivalId: string): Promise<OutputItem[]> {
  if (isDemoMode()) return []; // demo festivals have no videos
  const { data, error } = await createAdminClient()
    .from("video_outputs")
    .select("*")
    .eq("festival_id", festivalId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return toItems((data ?? []) as VideoOutput[]);
}

/** Outputs of the given jobs, grouped by job id. */
export async function listOutputsForJobs(jobIds: string[]): Promise<Map<string, OutputItem[]>> {
  const out = new Map<string, OutputItem[]>();
  if (jobIds.length === 0 || isDemoMode()) return out;
  const { data, error } = await createAdminClient()
    .from("video_outputs")
    .select("*")
    .in("job_id", jobIds)
    .order("created_at", { ascending: true });
  if (error) throw error;
  for (const item of await toItems((data ?? []) as VideoOutput[])) {
    out.set(item.job_id, [...(out.get(item.job_id) ?? []), item]);
  }
  return out;
}

export async function getOutputRow(outputId: string): Promise<VideoOutput | null> {
  if (isDemoMode()) return null;
  const { data, error } = await createAdminClient()
    .from("video_outputs")
    .select("*")
    .eq("id", outputId)
    .maybeSingle();
  if (error) throw error;
  return (data as VideoOutput | null) ?? null;
}

export async function setOutputPublic(outputId: string, isPublic: boolean): Promise<OutputItem> {
  const { data, error } = await createAdminClient()
    .from("video_outputs")
    .update({ is_public: isPublic })
    .eq("id", outputId)
    .select("*")
    .single();
  if (error) throw error;
  return (await toItems([data as VideoOutput]))[0];
}

/** Public outputs of a published festival (festival row must come from a published lookup). */
export async function listPublicOutputs(festivalId: string): Promise<PublicItem[]> {
  const { data, error } = await createAdminClient()
    .from("video_outputs")
    .select("*, festivals!inner(is_published)")
    .eq("festival_id", festivalId)
    .eq("is_public", true)
    .eq("festivals.is_published", true)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (await toItems((data ?? []) as VideoOutput[])).map(toPublicItem);
}

/** One public output of a published festival, for /v/[videoId]; null otherwise. */
export async function getPublicOutput(outputId: string): Promise<PublicOutput | null> {
  const row = await getOutputRow(outputId);
  if (!row || !row.is_public) return null;
  const { data, error } = await createAdminClient()
    .from("festivals")
    .select("id, slug, name, is_published")
    .eq("id", row.festival_id)
    .maybeSingle();
  if (error) throw error;
  const f = data as Pick<Festival, "id" | "slug" | "name" | "is_published"> | null;
  if (!f || !f.is_published) return null;
  const item = toPublicItem((await toItems([row]))[0]);
  return { ...item, festival: { id: f.id, slug: f.slug, name: f.name } };
}
