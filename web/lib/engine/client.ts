import { after } from "next/server";
import { appUrl, videoEngineUrl } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { creditedAs } from "@/lib/fan-settings";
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

/**
 * Send-side failure. Guarded on `queued`: if an engine callback already moved the job on
 * (processing / done / failed), a late send error must not overwrite it.
 */
async function failJob(jobId: string, message: string) {
  const { error } = await createAdminClient()
    .from("video_jobs")
    .update({ status: "failed", error: message.slice(0, 1000), updated_at: new Date().toISOString() })
    .eq("id", jobId)
    .eq("status", "queued");
  if (error) console.error("failJob update failed", error);
}

/** `engine_job_id` from a 2xx body, or null: it is informational ("if any", spec 03), never required. */
function engineJobIdFrom(text: string): string | null {
  try {
    const parsed = jobAcceptedSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data.engine_job_id : null;
  } catch {
    return null;
  }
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
      artist: x.artist_id && x.artist_name ? { id: x.artist_id, name: x.artist_name } : null,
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
      // "Show my name" / "Show my photo" off (/me/settings): "a fan", no picture.
      const shown = pr ? creditedAs(pr) : null;
      return {
        contributor_id: id,
        display_name: shown?.display_name ?? "Anonymous",
        avatar_url: shown?.avatar_path ? publicUrl("avatars", shown.avatar_path) : null,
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

    let engineJobId: string | null;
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
      // Any 2xx means the engine took the job (spec 08 expects 202 { engine_job_id }). Failing it
      // here would make `failed` terminal and drop the engine's later `done` callback.
      engineJobId = engineJobIdFrom(text);
    }

    // The id is stored whatever the status: a fast callback may already have advanced the job.
    if (engineJobId) {
      const { error: ie } = await db.from("video_jobs").update({ engine_job_id: engineJobId }).eq("id", jobId);
      if (ie) console.error("could not store engine_job_id", ie);
    }
    // Do not overwrite a status the engine already advanced via callback.
    const { error: ue } = await db
      .from("video_jobs")
      .update({ status: "sent", updated_at: new Date().toISOString() })
      .eq("id", jobId)
      .eq("status", "queued");
    if (ue) throw ue;
    if (engineMode() === "mock") after(() => runMock(job));
  } catch (err) {
    console.error("sendJob failed", err);
    await failJob(jobId, `Could not send job: ${(err as Error).message}`);
  }
}
