import { createHash } from "node:crypto";
import { ApiError } from "@/lib/api/http";
import { createAdminClient } from "@/lib/supabase/admin";
import type { JobStatus } from "@/lib/types/db";
import { videoEngineUrl } from "@/lib/env";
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

/** Clean up partial outputs only if this callback moved the job to failed. */
export function shouldCleanup(rowsUpdated: number): boolean {
  return rowsUpdated > 0;
}

/** HTTP callbacks are accepted only with a real engine configured; mock mode uses processCallback in-process. */
export function httpCallbackAllowed(): boolean {
  return Boolean(videoEngineUrl());
}

/** Stable uuid per (job, output index) so a repeated `done` cannot create duplicate rows. */
export function outputId(jobId: string, index: number): string {
  const h = createHash("sha1").update(`crowdcut-output:${jobId}:${index}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

function extFromContentType(ct: string | null): string {
  if (ct?.includes("png")) return "png";
  if (ct?.includes("webp")) return "webp";
  return "jpg";
}

async function download(url: string): Promise<{ data: ArrayBuffer; contentType: string | null }> {
  // Real engine: https only (the server fetches this URL). Mock mode uses local Supabase URLs.
  if (new URL(url).protocol !== "https:" && httpCallbackAllowed()) throw new Error("video/thumbnail URL must be https");
  const res = await fetch(url, { signal: AbortSignal.timeout(45_000) });
  if (!res.ok) throw new Error(`download ${res.status} for ${new URL(url).host}`);
  return { data: await res.arrayBuffer(), contentType: res.headers.get("content-type") };
}

async function storeOutput(festivalId: string, jobId: string, index: number, o: EngineOutput) {
  const db = createAdminClient();
  const id = outputId(jobId, index);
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
  const ins = await db.from("video_outputs").upsert({
    id,
    job_id: jobId,
    festival_id: festivalId,
    kind: o.kind,
    storage_path: `${base}.mp4`,
    thumbnail_path: thumbPath,
    duration_s: o.duration_s ?? null,
    credited_ids: o.credited_contributor_ids,
  }, { onConflict: "id", ignoreDuplicates: true });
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

  // done: store every output first, then flip to done (guarded). Output ids are deterministic,
  // so a concurrent or repeated `done` rewrites the same rows instead of duplicating them.
  try {
    for (const [i, o] of body.outputs.entries()) await storeOutput(job.festival_id, job.id, i, o);
  } catch (err) {
    // Fail first (guarded); only clean up if this callback is the one that failed the job,
    // so a concurrent successful `done` never loses its outputs.
    const { data: failedRows, error: fe } = await db
      .from("video_jobs")
      .update({ status: "failed", error: `Storing output failed: ${(err as Error).message}`.slice(0, 1000), updated_at: new Date().toISOString() })
      .eq("id", job.id)
      .in("status", OPEN)
      .select("id");
    if (fe) console.error("could not mark job failed", fe);
    if (shouldCleanup(failedRows?.length ?? 0)) await discardOutputs(job.festival_id, job.id);
    throw err;
  }
  const { data: flipped, error: ce } = await db
    .from("video_jobs")
    .update({ status: "done", progress: 100, error: null, updated_at: new Date().toISOString() })
    .eq("id", job.id)
    .in("status", OPEN)
    .select("id");
  if (ce) throw ce;
  return flipped && flipped.length > 0 ? "applied" : "ignored";
}

async function discardOutputs(festivalId: string, jobId: string) {
  const db = createAdminClient();
  const folder = `${festivalId}/${jobId}`;
  const { data: files, error: le } = await db.storage.from("outputs").list(folder);
  if (le) console.error("discard list failed", le);
  if (files?.length) {
    const { error: re } = await db.storage.from("outputs").remove(files.map((f) => `${folder}/${f.name}`));
    if (re) console.error("discard remove failed", re);
  }
  const { error: de } = await db.from("video_outputs").delete().eq("job_id", jobId);
  if (de) console.error("discard rows failed", de);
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
