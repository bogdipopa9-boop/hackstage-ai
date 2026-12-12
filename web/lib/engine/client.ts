import { after } from "next/server";
import { appUrl, videoEngineUrl } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicUrl, signedUrl } from "@/lib/storage";
import type { Festival, Media, Profile, VideoJob } from "@/lib/types/db";
import { acceptJob, runMock } from "./mock";
import { resolveSecret, sign } from "./signature";
import { jobAcceptedSchema, jobRequestSchema, type JobRequest } from "./types";

/** Mock engine is used exactly when VIDEO_ENGINE_URL is unset. */
export function engineMode(): "mock" | "real" {
  return videoEngineUrl() ? "real" : "mock";
}

const DAY = 24 * 3600;

async function failJob(jobId: string, message: string) {
  const { error } = await createAdminClient()
    .from("video_jobs")
    .update({ status: "failed", error: message.slice(0, 1000), updated_at: new Date().toISOString() })
    .eq("id", jobId);
  if (error) console.error("failJob update failed", error);
}

/** Builds the spec 08 request from the DB. Throws if the job or its media are gone. */
export async function buildJobRequest(job: VideoJob): Promise<JobRequest> {
  const db = createAdminClient();
  const { data: f, error: fe } = await db.from("festivals").select("*").eq("id", job.festival_id).maybeSingle();
  if (fe) throw fe;
  if (!f) throw new Error("festival not found");
  const festival = f as Festival;

  const { data: m, error: me } = await db.from("media").select("*").in("id", job.media_ids);
  if (me) throw me;
  const media = ((m ?? []) as Media[]).filter((x) => x.status !== "hidden" && x.status !== "pending_upload");
  if (media.length === 0) throw new Error("no usable media left for this job");

  const contributorIds = [...new Set(media.map((x) => x.contributor_id))];
  const { data: p, error: pe } = await db.from("profiles").select("*").in("id", contributorIds);
  if (pe) throw pe;
  const profiles = (p ?? []) as Profile[];

  const mediaOut = await Promise.all(
    media.map(async (x) => ({
      media_id: x.id,
      type: x.type,
      url: await signedUrl("media", x.storage_path, DAY),
      mime_type: x.mime_type,
      duration_s: x.duration_s,
      width: x.width,
      height: x.height,
      trim_start_s: x.trim_start_s ?? null,
      trim_end_s: x.trim_end_s ?? null,
      contributor_id: x.contributor_id,
    })),
  );

  return jobRequestSchema.parse({
    job_id: job.id,
    kind: job.kind,
    festival: {
      id: festival.id,
      name: festival.name,
      theme: festival.theme,
      logo_url: festival.logo_path ? publicUrl("covers", festival.logo_path) : null,
    },
    media: mediaOut,
    contributors: contributorIds.map((id) => {
      const pr = profiles.find((x) => x.id === id);
      return {
        contributor_id: id,
        display_name: pr?.display_name ?? "Anonymous",
        avatar_url: pr?.avatar_path ? publicUrl("avatars", pr.avatar_path) : null,
      };
    }),
    ...(job.options ? { options: job.options } : {}),
    callback_url: `${appUrl()}/api/engine/callback`,
  });
}

/**
 * Sends a queued job to the engine and updates the row (`sent` or `failed`). Never throws.
 * Must be called from a route handler (the mock schedules its work with `after()`).
 */
export async function sendJob(jobId: string): Promise<void> {
  const db = createAdminClient();
  try {
    const { data, error } = await db.from("video_jobs").select("*").eq("id", jobId).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("job not found");
    const job = data as VideoJob;

    let body: JobRequest;
    try {
      body = await buildJobRequest(job);
    } catch (err) {
      await failJob(jobId, `Could not build job request: ${(err as Error).message}`);
      return;
    }

    let engineJobId: string;
    if (engineMode() === "mock") {
      engineJobId = acceptJob(jobId);
    } else {
      let secret: string;
      try {
        secret = resolveSecret();
      } catch (err) {
        await failJob(jobId, (err as Error).message);
        return;
      }
      const raw = JSON.stringify(body);
      let res: Response;
      try {
        res = await fetch(`${videoEngineUrl()!.replace(/\/+$/, "")}/jobs`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Signature": sign(raw, secret) },
          body: raw,
          signal: AbortSignal.timeout(20_000),
        });
      } catch (err) {
        await failJob(jobId, `Engine unreachable: ${(err as Error).message}`);
        return;
      }
      const text = await res.text();
      if (!res.ok) {
        await failJob(jobId, `Engine responded ${res.status}: ${text}`);
        return;
      }
      let parsed;
      try {
        parsed = jobAcceptedSchema.safeParse(JSON.parse(text));
      } catch {
        parsed = null;
      }
      if (!parsed?.success) {
        await failJob(jobId, `Engine response had no engine_job_id: ${text}`);
        return;
      }
      engineJobId = parsed.data.engine_job_id;
    }

    // Do not overwrite a status the engine already advanced via callback.
    const { error: ue } = await db
      .from("video_jobs")
      .update({ status: "sent", engine_job_id: engineJobId, updated_at: new Date().toISOString() })
      .eq("id", jobId)
      .eq("status", "queued");
    if (ue) throw ue;
    if (engineMode() === "mock") after(() => runMock(job));
  } catch (err) {
    console.error("sendJob failed", err);
    await failJob(jobId, `Could not send job: ${(err as Error).message}`);
  }
}
