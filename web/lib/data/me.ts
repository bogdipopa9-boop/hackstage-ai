import { ApiError } from "@/lib/api/http";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicUrl, signedUrl } from "@/lib/storage";
import type { Festival, Media, Profile, Submission, VideoOutput } from "@/lib/types/db";
import type { UpdateMeInput } from "@/lib/validation/me";

export type Me = {
  id: string;
  kind: Profile["kind"];
  display_name: string | null;
  avatar_url: string | null;
  notify_email: string | null;
  role: string | null;
  onboarded: boolean;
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
 * "I run a festival" (added on 12 Dec 2026 at Razvan's request): the signed-in account becomes a festival
 * account and goes through the organizer onboarding (/org/welcome) next. The caller checked the 0004 rule
 * (non-anonymous user with an email); the 0006 guard trigger checks it again in the database, so no code
 * path can give an anonymous user the festival side. Already a festival account: nothing changes.
 */
export async function becomeFestivalAccount(userId: string): Promise<Me> {
  const current = await getMe(userId);
  if (current.kind === "festival") return current;
  const { error } = await createAdminClient()
    .from("profiles")
    .update({ kind: "festival", onboarded_at: null })
    .eq("id", userId)
    .eq("kind", "attendee");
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

/** Own clips grouped by festival, plus public videos the user is credited in. */
export async function listMySubmissions(
  userId: string,
): Promise<{ festivals: MySubmissionGroup[]; credited_videos: CreditedVideo[] }> {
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
  const outputs = (outs.data ?? []) as VideoOutput[];

  const festivalIds = [...new Set(submissions.map((s) => s.festival_id))];
  const fRes = festivalIds.length
    ? await db.from("festivals").select("id, slug, name, cover_path").in("id", festivalIds)
    : { data: [], error: null };
  if (fRes.error) throw fRes.error;
  const festivals = new Map(
    ((fRes.data ?? []) as Pick<Festival, "id" | "slug" | "name" | "cover_path">[]).map((f) => [f.id, f]),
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

  const credited_videos = await Promise.all(
    outputs.map(async (o) => ({
      id: o.id,
      festival_id: o.festival_id,
      kind: o.kind,
      url: await signedUrl("outputs", o.storage_path, 3600),
      thumbnail_url: o.thumbnail_path ? await signedUrl("outputs", o.thumbnail_path, 3600) : null,
      duration_s: o.duration_s,
    })),
  );
  return { festivals: [...groups.values()], credited_videos };
}

async function removeObjects(bucket: "media" | "avatars", paths: string[]) {
  const db = createAdminClient();
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await db.storage.from(bucket).remove(paths.slice(i, i + 100));
    if (error) throw error;
  }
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
