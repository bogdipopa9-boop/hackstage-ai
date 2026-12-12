import { ApiError } from "@/lib/api/http";
import { isDemoMode } from "@/lib/demo/festivals";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Festival, Media, VideoJob } from "@/lib/types/db";
import type { CreateVideoJobInput } from "@/lib/validation/jobs";
import { listOutputsForJobs, type OutputItem } from "./outputs";

export type JobWithOutputs = VideoJob & { outputs: OutputItem[] };

async function withOutputs(jobs: VideoJob[]): Promise<JobWithOutputs[]> {
  const outputs = await listOutputsForJobs(jobs.map((j) => j.id));
  return jobs.map((j) => ({ ...j, outputs: outputs.get(j.id) ?? [] }));
}

/** Resolves the media a job will use; 400 if empty or if ids do not belong to the festival. */
export async function resolveJobMediaIds(festivalId: string, requested?: string[]): Promise<string[]> {
  const db = createAdminClient();
  if (requested) {
    const ids = [...new Set(requested)];
    const { data, error } = await db
      .from("media")
      .select("id, status")
      .eq("festival_id", festivalId)
      .in("id", ids);
    if (error) throw error;
    const rows = (data ?? []) as Pick<Media, "id" | "status">[];
    if (rows.length !== ids.length) {
      throw new ApiError(400, "validation", "media_ids must all belong to this festival");
    }
    if (rows.some((r) => r.status !== "uploaded" && r.status !== "approved")) {
      throw new ApiError(400, "validation", "media_ids include media that is not available");
    }
    return ids;
  }
  const { data, error } = await db
    .from("media")
    .select("id")
    .eq("festival_id", festivalId)
    .in("status", ["uploaded", "approved"])
    .order("created_at", { ascending: true });
  if (error) throw error;
  const ids = (data ?? []).map((r) => r.id as string);
  if (ids.length === 0) throw new ApiError(400, "validation", "No uploaded media to build a video from");
  return ids;
}

export async function createJob(festival: Festival, input: CreateVideoJobInput): Promise<VideoJob> {
  const mediaIds = await resolveJobMediaIds(festival.id, input.media_ids);
  const { data, error } = await createAdminClient()
    .from("video_jobs")
    .insert({
      festival_id: festival.id,
      requested_by: festival.owner_id,
      kind: input.kind,
      media_ids: mediaIds,
      options: input.options ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as VideoJob;
}

export async function getJobRow(jobId: string): Promise<VideoJob | null> {
  if (isDemoMode()) return null; // demo festivals have no jobs
  const { data, error } = await createAdminClient().from("video_jobs").select("*").eq("id", jobId).maybeSingle();
  if (error) throw error;
  return (data as VideoJob | null) ?? null;
}

export async function getJob(jobId: string): Promise<JobWithOutputs | null> {
  const row = await getJobRow(jobId);
  return row ? (await withOutputs([row]))[0] : null;
}

export async function listJobs(festivalId: string): Promise<JobWithOutputs[]> {
  if (isDemoMode()) return [];
  const { data, error } = await createAdminClient()
    .from("video_jobs")
    .select("*")
    .eq("festival_id", festivalId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return withOutputs((data ?? []) as VideoJob[]);
}

/** Moves a failed job back to `queued`; false if it was not failed (race-safe). */
export async function resetFailedJob(jobId: string): Promise<boolean> {
  const { data, error } = await createAdminClient()
    .from("video_jobs")
    .update({ status: "queued", error: null, progress: null, engine_job_id: null, updated_at: new Date().toISOString() })
    .eq("id", jobId)
    .eq("status", "failed")
    .select("id");
  if (error) throw error;
  return (data ?? []).length > 0;
}
