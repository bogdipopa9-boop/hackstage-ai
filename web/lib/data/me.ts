import { ApiError } from "@/lib/api/http";
import { createAdminClient } from "@/lib/supabase/admin";
import { fanSettingsFrom, type FanSettings } from "@/lib/fan-settings";
import { publicUrl, removeObjects, signedUrl } from "@/lib/storage";
import type { Festival, Media, Profile, Submission, VideoJob, VideoOutput } from "@/lib/types/db";
import type { UpdateMeInput } from "@/lib/validation/me";

export type Me = FanSettings & {
  id: string;
  kind: Profile["kind"];
  display_name: string | null;
  avatar_url: string | null;
  notify_email: string | null;
  role: string | null;
  onboarded: boolean;
  /** False until the person answered "How are you using CrowdCut?" after sign-in. */
  kind_chosen: boolean;
};

function toMe(p: Profile): Me {
  return {
    id: p.id,
    kind: p.kind,
    display_name: p.display_name,
    avatar_url: p.avatar_path ? publicUrl("avatars", p.avatar_path) : null,
    notify_email: p.notify_email,
    role: p.role,
    onboarded: p.onboarded_at !== null,
    kind_chosen: p.kind_chosen_at !== null,
    ...fanSettingsFrom(p),
  };
}

export async function getMe(userId: string): Promise<Me> {
  const { data, error } = await createAdminClient().from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiError(404, "not_found", "Profile not found");
  return toMe(data as Profile);
}

export async function updateMe(userId: string, input: UpdateMeInput): Promise<Me> {
  const { onboarded, ...rest } = input;
  const patch: Record<string, unknown> = { ...rest };
  if (onboarded) patch.onboarded_at = new Date().toISOString();
  const db = createAdminClient();
  if (Object.keys(patch).length > 0) {
    const { error } = await db.from("profiles").update(patch).eq("id", userId);
    if (error) throw error;
  }
  return getMe(userId);
}

/**
 * The answer to "How are you using CrowdCut?" (asked once, after sign-in): sets `kind` and
 * `kind_chosen_at`. Asking again with the same answer is a no-op; a different answer after choosing is
 * 409 `already_chosen`; attendee for an account that owns a festival is 409 `owns_festivals`. Choosing festival also marks the profile
 * onboarded (onboarded_at = now if null): there is no organizer onboarding screen.
 */
export async function chooseKind(userId: string, profile: Profile, kind: Profile["kind"]): Promise<Me> {
  if (profile.kind_chosen_at) {
    if (profile.kind !== kind) throw new ApiError(409, "already_chosen", "You already chose how you use CrowdCut.");
    return getMe(userId);
  }
  const db = createAdminClient();
  if (kind === "attendee") {
    // Defence in depth (0007 marks festival accounts as chosen): an account that owns a festival never
    // turns into an attendee, or it would lose its dashboard with no way back.
    const { data: owned, error: ownedError } = await db.from("festivals").select("id").eq("owner_id", userId).limit(1);
    if (ownedError) throw ownedError;
    if (owned && owned.length > 0) {
      throw new ApiError(409, "owns_festivals", "This account runs a festival, so it stays a festival account.");
    }
  }
  const patch: Record<string, unknown> = { kind, kind_chosen_at: new Date().toISOString() };
  if (kind === "festival" && !profile.onboarded_at) patch.onboarded_at = new Date().toISOString();
  const { error } = await db.from("profiles").update(patch).eq("id", userId);
  if (error) throw error;
  return getMe(userId);
}

export type MyClip = {
  id: string;
  type: Media["type"];
  status: Media["status"];
  duration_s: number | null;
  url: string;
  created_at: string;
};
export type MySubmissionGroup = {
  festival: { id: string; slug: string; name: string; cover_url: string | null };
  submissions: { id: string; submitted_at: string | null; media: MyClip[] }[];
};
export type CreditedVideo = {
  id: string;
  festival_id: string;
  kind: VideoOutput["kind"];
  url: string;
  thumbnail_url: string | null;
  duration_s: number | null;
};

/** A finished video the fan is part of (see `videosImIn`), for the profile's "You're in" list. */
export type MyVideo = {
  id: string;
  festival: { id: string; slug: string; name: string };
  kind: VideoOutput["kind"];
  url: string;
  thumbnail_url: string | null;
  duration_s: number | null;
  created_at: string;
  /** True: on the end card (credited_ids). False: made from a job that one of the fan's clips was sent to. */
  credited: boolean;
};

type OutputRow = Pick<VideoOutput, "id" | "job_id" | "festival_id" | "credited_ids" | "is_public" | "created_at">;

/**
 * Which videos a fan is part of. A video counts when it is public, its festival is published (so
 * `/v/:id` opens), and either
 *  - the fan is in its `credited_ids` (the engine's end card: kept even after the fan removed clips), or
 *  - one of the fan's clips is in the `media_ids` of the job that made it (the clips sent to the engine).
 * The app doesn't store the engine's `used_media_ids`, so the second case means "made from clips that
 * include yours", not "your shot is on screen". Newest first, one entry per video.
 */
export function videosImIn<T extends OutputRow>(input: {
  userId: string;
  outputs: readonly T[];
  jobs: readonly Pick<VideoJob, "id" | "media_ids">[];
  myMediaIds: readonly string[];
  publishedFestivalIds: ReadonlySet<string>;
}): { output: T; credited: boolean }[] {
  const mine = new Set(input.myMediaIds);
  const jobsWithMyClips = new Set(input.jobs.filter((j) => j.media_ids.some((id) => mine.has(id))).map((j) => j.id));
  const seen = new Set<string>();
  const out: { output: T; credited: boolean }[] = [];
  for (const o of [...input.outputs].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    if (seen.has(o.id) || !o.is_public || !input.publishedFestivalIds.has(o.festival_id)) continue;
    const credited = o.credited_ids.includes(input.userId);
    if (!credited && !jobsWithMyClips.has(o.job_id)) continue;
    seen.add(o.id);
    out.push({ output: o, credited });
  }
  return out;
}

/**
 * Own clips grouped by festival, the videos the user is part of (`videos`, see `videosImIn`) and, for
 * the bell and /me/notifications, the subset they are credited in (`credited_videos`).
 */
export async function listMySubmissions(
  userId: string,
): Promise<{ festivals: MySubmissionGroup[]; credited_videos: CreditedVideo[]; videos: MyVideo[] }> {
  const db = createAdminClient();
  const [subs, media, outs] = await Promise.all([
    db.from("submissions").select("*").eq("contributor_id", userId).order("created_at", { ascending: false }),
    db
      .from("media")
      .select("*")
      .eq("contributor_id", userId)
      .neq("status", "pending_upload")
      .order("created_at", { ascending: true }),
    db
      .from("video_outputs")
      .select("*")
      .contains("credited_ids", [userId])
      .eq("is_public", true)
      .order("created_at", { ascending: false }),
  ]);
  if (subs.error) throw subs.error;
  if (media.error) throw media.error;
  if (outs.error) throw outs.error;

  const submissions = (subs.data ?? []) as Submission[];
  const mediaRows = (media.data ?? []) as Media[];
  const creditedOutputs = (outs.data ?? []) as VideoOutput[];

  // Videos made from the user's clips: finished jobs at the festivals they sent to, matched in code
  // (a few jobs per festival; filtering media_ids by hundreds of ids in the URL would be the bigger cost).
  const sentFestivalIds = [...new Set(submissions.map((s) => s.festival_id))];
  const jRes = sentFestivalIds.length && mediaRows.length
    ? await db.from("video_jobs").select("id, media_ids").in("festival_id", sentFestivalIds).eq("status", "done")
    : { data: [], error: null };
  if (jRes.error) throw jRes.error;
  const jobs = (jRes.data ?? []) as Pick<VideoJob, "id" | "media_ids">[];
  const myMediaIds = mediaRows.map((m) => m.id);
  const myIds = new Set(myMediaIds);
  const jobIds = jobs.filter((j) => j.media_ids.some((id) => myIds.has(id))).map((j) => j.id);
  const oRes = jobIds.length
    ? await db.from("video_outputs").select("*").in("job_id", jobIds).eq("is_public", true)
    : { data: [], error: null };
  if (oRes.error) throw oRes.error;
  const outputs = [...creditedOutputs, ...((oRes.data ?? []) as VideoOutput[])];

  const festivalIds = [...new Set([...sentFestivalIds, ...outputs.map((o) => o.festival_id)])];
  const fRes = festivalIds.length
    ? await db.from("festivals").select("id, slug, name, cover_path, is_published").in("id", festivalIds)
    : { data: [], error: null };
  if (fRes.error) throw fRes.error;
  const festivals = new Map(
    ((fRes.data ?? []) as Pick<Festival, "id" | "slug" | "name" | "cover_path" | "is_published">[]).map((f) => [f.id, f]),
  );

  const clips = new Map<string, MyClip[]>();
  await Promise.all(
    mediaRows.map(async (m) => {
      const clip: MyClip = {
        id: m.id,
        type: m.type,
        status: m.status,
        duration_s: m.duration_s,
        url: await signedUrl("media", m.storage_path, 3600),
        created_at: m.created_at,
      };
      clips.set(m.submission_id, [...(clips.get(m.submission_id) ?? []), clip]);
    }),
  );

  const groups = new Map<string, MySubmissionGroup>();
  for (const s of submissions) {
    const f = festivals.get(s.festival_id);
    if (!f) continue;
    const media = (clips.get(s.id) ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at));
    if (media.length === 0) continue;
    const g = groups.get(f.id) ?? {
      festival: {
        id: f.id,
        slug: f.slug,
        name: f.name,
        cover_url: f.cover_path ? publicUrl("covers", f.cover_path) : null,
      },
      submissions: [],
    };
    g.submissions.push({ id: s.id, submitted_at: s.submitted_at, media });
    groups.set(f.id, g);
  }

  const published = new Set([...festivals.values()].filter((f) => f.is_published).map((f) => f.id));
  const picked = videosImIn({ userId, outputs, jobs, myMediaIds, publishedFestivalIds: published });
  const videos: MyVideo[] = await Promise.all(
    picked.map(async ({ output: o, credited }) => {
      const f = festivals.get(o.festival_id)!; // published ⊂ festivals
      return {
        id: o.id,
        festival: { id: f.id, slug: f.slug, name: f.name },
        kind: o.kind,
        url: await signedUrl("outputs", o.storage_path, 3600),
        thumbnail_url: o.thumbnail_path ? await signedUrl("outputs", o.thumbnail_path, 3600) : null,
        duration_s: o.duration_s === null ? null : Number(o.duration_s),
        created_at: o.created_at,
        credited,
      };
    }),
  );
  const credited_videos: CreditedVideo[] = videos
    .filter((v) => v.credited)
    .map((v) => ({
      id: v.id,
      festival_id: v.festival.id,
      kind: v.kind,
      url: v.url,
      thumbnail_url: v.thumbnail_url,
      duration_s: v.duration_s,
    }));
  return { festivals: [...groups.values()], credited_videos, videos };
}

/** Removes all own media (storage objects, rows) and the now-empty submissions. Rendered videos live in `outputs` and are untouched. */
export async function deleteMyMedia(userId: string): Promise<{ deleted: number }> {
  const db = createAdminClient();
  const { data, error } = await db.from("media").select("storage_path").eq("contributor_id", userId);
  if (error) throw error;
  const paths = (data ?? []).map((m) => m.storage_path as string);
  await removeObjects("media", paths);
  const m = await db.from("media").delete().eq("contributor_id", userId);
  if (m.error) throw m.error;
  const s = await db.from("submissions").delete().eq("contributor_id", userId);
  if (s.error) throw s.error;
  return { deleted: paths.length };
}

/** Deletes own media, avatar objects and the auth user (profile cascades). */
export async function deleteMe(userId: string): Promise<void> {
  const db = createAdminClient();
  const owned = await db.from("festivals").select("id").eq("owner_id", userId).limit(1);
  if (owned.error) throw owned.error;
  if ((owned.data ?? []).length > 0) {
    throw new ApiError(409, "conflict", "Delete your festivals before deleting the account");
  }
  await deleteMyMedia(userId);
  const list = await db.storage.from("avatars").list(userId, { limit: 100 });
  if (!list.error && list.data?.length) {
    await removeObjects("avatars", list.data.map((o) => `${userId}/${o.name}`));
  }
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) throw error;
}
