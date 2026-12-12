import { afterEach, describe, expect, it, vi } from "vitest";
import { sign, verify, resolveSecret, DEV_SECRET } from "@/lib/engine/signature";
import { callbackSchema, jobRequestSchema } from "@/lib/engine/types";
import { decideCallback, httpCallbackAllowed, outputId, shouldCleanup } from "@/lib/engine/callback";
import { engineMode } from "@/lib/engine/client";
import { createVideoJobSchema } from "@/lib/validation/jobs";

const id = "11111111-1111-4111-8111-111111111111";

afterEach(() => vi.unstubAllEnvs());

describe("signature", () => {
  it("round trips and has sha256= prefix", () => {
    const body = JSON.stringify({ a: 1 });
    const sig = sign(body, "s3cret");
    expect(sig).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(verify(body, sig, "s3cret")).toBe(true);
  });
  it("rejects tampered body, wrong secret, missing or malformed header", () => {
    const body = JSON.stringify({ a: 1 });
    const sig = sign(body, "s3cret");
    expect(verify(body + " ", sig, "s3cret")).toBe(false);
    expect(verify(body, sig, "other")).toBe(false);
    expect(verify(body, null, "s3cret")).toBe(false);
    expect(verify(body, "sha256=abc", "s3cret")).toBe(false);
  });
});

describe("env behaviour", () => {
  it("mock mode when VIDEO_ENGINE_URL is unset", () => {
    vi.stubEnv("VIDEO_ENGINE_URL", "");
    expect(engineMode()).toBe("mock");
    vi.stubEnv("VIDEO_ENGINE_URL", "https://engine.example");
    expect(engineMode()).toBe("real");
  });
  it("dev secret only in mock mode", () => {
    vi.stubEnv("VIDEO_ENGINE_URL", "");
    vi.stubEnv("VIDEO_ENGINE_SECRET", "");
    expect(resolveSecret()).toBe(DEV_SECRET);
    vi.stubEnv("VIDEO_ENGINE_URL", "https://engine.example");
    expect(() => resolveSecret()).toThrow();
    vi.stubEnv("VIDEO_ENGINE_SECRET", "real");
    expect(resolveSecret()).toBe("real");
  });
});

describe("callback schemas", () => {
  it("parses processing, done, failed", () => {
    expect(callbackSchema.safeParse({ job_id: id, status: "processing", progress: 40 }).success).toBe(true);
    expect(
      callbackSchema.safeParse({
        job_id: id,
        status: "done",
        outputs: [
          {
            kind: "aftermovie",
            video_url: "https://x.test/a.mp4",
            thumbnail_url: null,
            duration_s: 62,
            used_media_ids: [id],
            credited_contributor_ids: [id],
          },
        ],
      }).success,
    ).toBe(true);
    expect(callbackSchema.safeParse({ job_id: id, status: "failed", error: "boom" }).success).toBe(true);
  });
  it("rejects bad bodies", () => {
    expect(callbackSchema.safeParse({ job_id: id, status: "processing" }).success).toBe(false);
    expect(callbackSchema.safeParse({ job_id: id, status: "done", outputs: [] }).success).toBe(false);
    expect(callbackSchema.safeParse({ job_id: "nope", status: "failed", error: "x" }).success).toBe(false);
    expect(callbackSchema.safeParse({ job_id: id, status: "weird" }).success).toBe(false);
  });
});

describe("decideCallback", () => {
  it("ignores everything for terminal jobs, applies otherwise", () => {
    expect(decideCallback("done")).toBe("ignore");
    expect(decideCallback("failed")).toBe("ignore");
    expect(decideCallback("sent")).toBe("apply");
    expect(decideCallback("processing")).toBe("apply");
    expect(decideCallback("queued")).toBe("apply");
  });
});

describe("job request/body", () => {
  it("passes options through", () => {
    const r = createVideoJobSchema.parse({ kind: "reel", options: { format: "reel", days: ["fri"], extras: [] } });
    expect(r.options).toEqual({ format: "reel", days: ["fri"], extras: [] });
  });
  it("job request schema accepts spec shape", () => {
    expect(
      jobRequestSchema.safeParse({
        job_id: id,
        kind: "aftermovie",
        festival: { id, name: "F", theme: {}, logo_url: null },
        media: [],
        contributors: [],
        callback_url: "http://x/api/engine/callback",
      }).success,
    ).toBe(true);
  });
  it("media items carry trim_start_s / trim_end_s (null when untrimmed)", () => {
    const item = {
      media_id: id,
      type: "video" as const,
      url: "https://x/clip.mp4",
      mime_type: "video/mp4",
      duration_s: 10,
      width: 1920,
      height: 1080,
      artist: null,
      contributor_id: id,
    };
    const req = (media: object[]) => ({
      job_id: id,
      kind: "aftermovie",
      festival: { id, name: "F", theme: {}, logo_url: null },
      media,
      contributors: [],
      callback_url: "http://x/api/engine/callback",
    });
    expect(jobRequestSchema.safeParse(req([{ ...item, trim_start_s: 1.5, trim_end_s: 8 }])).success).toBe(true);
    expect(jobRequestSchema.safeParse(req([{ ...item, trim_start_s: null, trim_end_s: null }])).success).toBe(true);
    expect(jobRequestSchema.safeParse(req([item])).success).toBe(false);
  });
  it("media items carry the artist the fan picked, or null (added 12 Dec)", () => {
    const item = {
      media_id: id,
      type: "video" as const,
      url: "https://x/clip.mp4",
      mime_type: "video/mp4",
      duration_s: 10,
      width: 1920,
      height: 1080,
      trim_start_s: null,
      trim_end_s: null,
      contributor_id: id,
    };
    const req = (media: object[]) => ({
      job_id: id,
      kind: "reel",
      festival: { id, name: "F", theme: {}, logo_url: null },
      media,
      contributors: [],
      callback_url: "http://x/api/engine/callback",
    });
    expect(jobRequestSchema.safeParse(req([{ ...item, artist: { id: "dj-snake", name: "DJ Snake" } }])).success).toBe(true);
    expect(jobRequestSchema.safeParse(req([{ ...item, artist: null }])).success).toBe(true);
    expect(jobRequestSchema.safeParse(req([item])).success).toBe(false);
    expect(jobRequestSchema.safeParse(req([{ ...item, artist: { id: "x" } }])).success).toBe(false);
  });
});

describe("callback hardening", () => {
  it("mock mode rejects HTTP callbacks, real mode accepts them", () => {
    vi.stubEnv("VIDEO_ENGINE_URL", "");
    expect(httpCallbackAllowed()).toBe(false);
    vi.stubEnv("VIDEO_ENGINE_URL", "https://engine.example");
    expect(httpCallbackAllowed()).toBe(true);
  });
  it("output id is a stable uuid per (job, index)", () => {
    expect(outputId(id, 0)).toBe(outputId(id, 0));
    expect(outputId(id, 0)).not.toBe(outputId(id, 1));
    expect(outputId(id, 0)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe("shouldCleanup", () => {
  it("cleans up only when this callback failed the job", () => {
    expect(shouldCleanup(1)).toBe(true);
    expect(shouldCleanup(0)).toBe(false);
  });
});
