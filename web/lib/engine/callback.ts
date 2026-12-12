import { randomUUID } from "node:crypto";
import { ApiError } from "@/lib/api/http";
import { createAdminClient } from "@/lib/supabase/admin";
import type { JobStatus } from "@/lib/types/db";
import { verify } from "./signature";
import { callbackSchema, type CallbackBody, type EngineOutput } from "./types";

export type CallbackDecision = "apply" | "ignore";

/**
 * Idempotency / ordering rule: a job that is already `done` or `failed` never changes through a
 * callback (repeated `done`, late `processing`, etc. do nothing). Retry resets the job first.
 */
export function decideCallback(current: JobStatus): CallbackDecision {
  return current === "done" || current === "failed" ? "ignore" : "apply";
}

const OPEN: JobStatus[] = ["queued", "sent", "processing"];

function extFromContentType(ct: string | null): string {
  if (ct?.includes("png")) return "png";
  if (ct?.includes("webp")) return "webp";
  return "jpg";
}

async function download(url: string): Promise<{ data: ArrayBuffer; contentType: string | null }> {
  const res = await fetch(url, { signal: AbortSignal.timeout(45_000) });
  if (!res.ok) throw new Error(`download ${res.status} for ${new URL(url).host}`);
  return { data: await res.arrayBuffer(), contentType: res.headers.get("content-type") };
}

async function storeOutput(festivalId: string, jobId: string, o: EngineOutput) {
  const db = createAdminClient();
  const id = randomUUID();
  const base = `${festivalId}/${jobId}/${id}`;
  const video = await download(o.video_url);
  const up = await db.storage.from("outputs").upload(`${base}.mp4`, video.data, {
    contentType: "video/mp4",
    upsert: true,
  });
  if (up.error) throw new Error(`upload failed: ${up.error.message}`);
  let thumbPath: string | null = null;
  if (o.thumbnail_url) {
    const t = await download(o.thumbnail_url);
    thumbPath = `${base}.${extFromContentType(t.contentType)}`;
    const tu = await db.storage.from("outputs").upload(thumbPath, t.data, {
      contentType: t.contentType ?? "image/jpeg",
      upsert: true,
    });
    if (tu.error) throw new Error(`thumbnail upload failed: ${tu.error.message}`);
  }
  const ins = await db.from("video_outputs").insert({
    id,
    job_id: jobId,
    festival_id: festivalId,
    kind: o.kind,
    storage_path: `${base}.mp4`,
    thumbnail_path: thumbPath,
    duration_s: o.duration_s ?? null,
    credited_ids: o.credited_contributor_ids,
  });
  if (ins.error) throw ins.error;
}

/** Applies an already-verified callback body to the DB. */
export async function applyCallback(body: CallbackBody): Promise<"applied" | "ignored"> {
  const db = createAdminClient();
  const { data: job, error } = await db
    .from("video_jobs")
    .select("id, festival_id, status")
    .eq("id", body.job_id)
    .maybeSingle();
  if (error) throw error;
  if (!job) throw new ApiError(404, "not_found", "Job not found");
  if (decideCallback(job.status as JobStatus) === "ignore") return "ignored";

  const now = new Date().toISOString();
  if (body.status === "processing") {
    const { error: e } = await db
      .from("video_jobs")
      .update({ status: "processing", progress: Math.round(body.progress), updated_at: now })
      .eq("id", job.id)
      .in("status", OPEN);
    if (e) throw e;
    return "applied";
  }
  if (body.status === "failed") {
    const { error: e } = await db
      .from("video_jobs")
      .update({ status: "failed", error: body.error, updated_at: now })
      .eq("id", job.id)
      .in("status", OPEN);
    if (e) throw e;
    return "applied";
  }

  // done: claim atomically so concurrent repeats cannot insert outputs twice.
  const { data: claimed, error: ce } = await db
    .from("video_jobs")
    .update({ status: "done", progress: 100, error: null, updated_at: now })
    .eq("id", job.id)
    .in("status", OPEN)
    .select("id");
  if (ce) throw ce;
  if (!claimed || claimed.length === 0) return "ignored";
  try {
    for (const o of body.outputs) await storeOutput(job.festival_id, job.id, o);
  } catch (err) {
    await db
      .from("video_jobs")
      .update({ status: "failed", error: `Storing output failed: ${(err as Error).message}`, updated_at: new Date().toISOString() })
      .eq("id", job.id);
    throw err;
  }
  return "applied";
}

/** Shared by POST /api/engine/callback and the in-process mock: verify signature, parse, apply. */
export async function processCallback(rawBody: string, signature: string | null) {
  if (!verify(rawBody, signature)) throw new ApiError(401, "unauthorized", "Bad signature");
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    json = undefined;
  }
  return applyCallback(callbackSchema.parse(json));
}
