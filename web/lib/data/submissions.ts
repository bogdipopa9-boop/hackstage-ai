import { ApiError } from "@/lib/api/http";
import { findArtist, parseArtists } from "@/lib/artists";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSignedUpload, extFromMime } from "@/lib/storage";
import { MAX_FILES_PER_SUBMISSION, consentText } from "@/lib/limits";
import type { Festival, Media, Profile, Submission } from "@/lib/types/db";
import type { MediaFileInput } from "@/lib/validation/media";
import { isNotEnded } from "./dates";

/** Festival must be published and not ended to accept clips (409 otherwise). */
export function assertAcceptingSubmissions(f: Pick<Festival, "is_published" | "ends_on">, today?: string) {
  if (!f.is_published || !isNotEnded(f.ends_on, today)) {
    throw new ApiError(409, "festival_closed", "This festival is not accepting clips");
  }
}

export async function startSubmission(userId: string, profile: Profile, festivalId: string) {
  if (!profile.display_name?.trim()) {
    throw new ApiError(400, "display_name_required", "Add your name before submitting");
  }
  const db = createAdminClient();
  const { data } = await db.from("festivals").select("*").eq("id", festivalId).maybeSingle();
  const festival = data as Festival | null;
  if (!festival) throw new ApiError(404, "not_found", "Festival not found");
  assertAcceptingSubmissions(festival);
  const { data: sub, error } = await db
    .from("submissions")
    .insert({
      festival_id: festival.id,
      contributor_id: userId,
      consent_at: new Date().toISOString(),
      // Always the server's wording, never the client's copy.
      consent_text: consentText(festival.name),
    })
    .select("id")
    .single();
  if (error) throw error;
  return { submission_id: sub.id as string };
}

/** Loads a submission and enforces that the caller is its contributor (404/403). */
export async function getOwnSubmission(userId: string, submissionId: string): Promise<Submission> {
  const { data, error } = await createAdminClient()
    .from("submissions")
    .select("*")
    .eq("id", submissionId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiError(404, "not_found", "Submission not found");
  if (data.contributor_id !== userId) throw new ApiError(403, "forbidden", "Not your submission");
  return data as Submission;
}

export function mediaPath(festivalId: string, submissionId: string, mediaId: string, mime: string) {
  return `${festivalId}/${submissionId}/${mediaId}.${extFromMime(mime)}`;
}

export async function registerMedia(userId: string, submissionId: string, files: MediaFileInput[]) {
  const sub = await getOwnSubmission(userId, submissionId);
  if (sub.submitted_at) throw new ApiError(409, "conflict", "Submission already completed");
  const db = createAdminClient();
  const { data: f } = await db.from("festivals").select("*").eq("id", sub.festival_id).maybeSingle();
  if (!f) throw new ApiError(404, "not_found", "Festival not found");
  assertAcceptingSubmissions(f as Festival);

  const { count, error: cErr } = await db
    .from("media")
    .select("id", { count: "exact", head: true })
    .eq("submission_id", sub.id);
  if (cErr) throw cErr;
  if ((count ?? 0) + files.length > MAX_FILES_PER_SUBMISSION) {
    throw new ApiError(409, "too_many_files", `At most ${MAX_FILES_PER_SUBMISSION} files per submission`);
  }

  // Artist per clip (added 12 Dec): the id must be on the festival's line-up; the name is copied so
  // later line-up edits don't orphan the clip.
  const lineup = parseArtists((f as Festival).artists);
  const artists = files.map((file) => {
    if (!file.artist_id) return null;
    const a = findArtist(lineup, file.artist_id);
    if (!a) throw new ApiError(400, "validation", `Unknown artist_id "${file.artist_id}" for this festival`);
    return a;
  });

  const rows = files.map((file, i) => {
    const id = crypto.randomUUID();
    return {
      id,
      submission_id: sub.id,
      festival_id: sub.festival_id,
      contributor_id: userId,
      type: file.type,
      storage_path: mediaPath(sub.festival_id, sub.id, id, file.mime_type),
      mime_type: file.mime_type,
      size_bytes: file.size_bytes,
      duration_s: file.duration_s ?? null,
      width: file.width ?? null,
      height: file.height ?? null,
      trim_start_s: file.trim_start_s ?? null,
      trim_end_s: file.trim_end_s ?? null,
      artist_id: artists[i]?.id ?? null,
      artist_name: artists[i]?.name ?? null,
      status: "pending_upload",
    };
  });
  const ins = await db.from("media").insert(rows);
  if (ins.error) throw ins.error;
  try {
    return await Promise.all(
      rows.map(async (r) => ({ media_id: r.id, ...(await createSignedUpload("media", r.storage_path)) })),
    );
  } catch (err) {
    await db.from("media").delete().in("id", rows.map((r) => r.id));
    throw err;
  }
}

export async function completeSubmission(userId: string, submissionId: string, mediaIds: string[]) {
  const sub = await getOwnSubmission(userId, submissionId);
  const db = createAdminClient();
  const wanted = new Set(mediaIds.slice(0, MAX_FILES_PER_SUBMISSION));

  const { data, error } = await db.from("media").select("*").eq("submission_id", sub.id);
  if (error) throw error;
  const rows = (data ?? []) as Media[];

  // Only ids that belong to this submission are considered; one Storage listing verifies existence.
  const listing = await db.storage
    .from("media")
    .list(`${sub.festival_id}/${sub.id}`, { limit: MAX_FILES_PER_SUBMISSION * 2 });
  if (listing.error) throw listing.error;
  const present = new Set((listing.data ?? []).map((o) => o.name));

  const confirm = rows.filter(
    (m) => m.status === "pending_upload" && wanted.has(m.id) && present.has(m.storage_path.split("/").pop()!),
  );
  const confirmIds = new Set(confirm.map((m) => m.id));
  const drop = rows.filter((m) => m.status === "pending_upload" && !confirmIds.has(m.id));

  if (confirm.length) {
    const u = await db.from("media").update({ status: "uploaded" }).in("id", [...confirmIds]);
    if (u.error) throw u.error;
  }
  if (drop.length) {
    const dropIds = drop.map((m) => m.id);
    await db.storage.from("media").remove(drop.map((m) => m.storage_path));
    const d = await db.from("media").delete().in("id", dropIds);
    if (d.error) throw d.error;
  }
  const media_count = rows.filter((m) => m.status !== "pending_upload" && m.status !== "hidden").length + confirm.length;
  if (media_count === 0) {
    throw new ApiError(409, "no_files", "No uploaded files to submit");
  }
  const s = await db
    .from("submissions")
    .update({ submitted_at: sub.submitted_at ?? new Date().toISOString() })
    .eq("id", sub.id);
  if (s.error) throw s.error;
  return { submission_id: sub.id, media_count };
}
