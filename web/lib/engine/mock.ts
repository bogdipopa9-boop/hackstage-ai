// In-app mock engine (spec 08 "Mock engine"). Easy to delete: only client.ts imports this file.
// Runs inside Next.js `after()` with awaited delays so it works on serverless hosts.
import { createAdminClient } from "@/lib/supabase/admin";
import { signedUrl } from "@/lib/storage";
import type { Media, VideoJob } from "@/lib/types/db";
import { processCallback } from "./callback";
import { sign } from "./signature";
import type { CallbackBody } from "./types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Delivers a callback through the same signed path a real engine would use. */
async function deliver(body: CallbackBody) {
  const raw = JSON.stringify(body);
  await processCallback(raw, sign(raw));
}

async function buildDone(job: VideoJob): Promise<CallbackBody> {
  const { data, error } = await createAdminClient()
    .from("media")
    .select("*")
    .in("id", job.media_ids)
    .order("created_at", { ascending: true });
  if (error) throw error;
  const media = (data ?? []) as Media[];
  // The mock ignores trim_start_s / trim_end_s and returns the first clip whole.
  const first = media.find((m) => m.type === "video");
  if (!first) return { job_id: job.id, status: "failed", error: "Mock engine: job has no video clip" };
  return {
    job_id: job.id,
    status: "done",
    outputs: [
      {
        kind: job.kind,
        video_url: await signedUrl("media", first.storage_path, 3600),
        thumbnail_url: null,
        duration_s: first.duration_s,
        used_media_ids: [first.id],
        credited_contributor_ids: [...new Set(media.map((m) => m.contributor_id))],
      },
    ],
  };
}

/** Accepts a job (the 202 equivalent): returns the fake engine job id. Call `runMock` after the response. */
export function acceptJob(jobId: string): string {
  return `mock-${jobId}`;
}

/** 5 s -> processing 50, 10 s -> done. Never throws. */
export async function runMock(job: VideoJob): Promise<void> {
  try {
    await sleep(5000);
    await deliver({ job_id: job.id, status: "processing", progress: 50 });
    await sleep(5000);
    await deliver(await buildDone(job));
  } catch (err) {
    console.error("mock engine failed", err);
    try {
      await deliver({ job_id: job.id, status: "failed", error: `Mock engine: ${(err as Error).message}` });
    } catch {
      /* job already terminal or db down */
    }
  }
}
