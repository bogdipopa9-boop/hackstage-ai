import { z } from "zod";

/** Request bodies exactly as spec/08-video-engine-handoff.md. */

export const jobRequestSchema = z.object({
  job_id: z.string().uuid(),
  kind: z.enum(["aftermovie", "reel"]),
  festival: z.object({
    id: z.string().uuid(),
    name: z.string(),
    theme: z.unknown(),
    logo_url: z.string().nullable(),
  }),
  media: z.array(
    z.object({
      media_id: z.string().uuid(),
      type: z.enum(["video", "image"]),
      url: z.string(),
      mime_type: z.string(),
      duration_s: z.number().nullable(),
      width: z.number().nullable(),
      height: z.number().nullable(),
      /** Kept part of a video in seconds (trim as metadata); null when untrimmed. */
      trim_start_s: z.number().nullable(),
      trim_end_s: z.number().nullable(),
      /** Who the clip shows (fan's choice on the artist picker); null = not sure. Per-artist reels use it. */
      artist: z.object({ id: z.string(), name: z.string() }).nullable(),
      contributor_id: z.string().uuid(),
    }),
  ),
  contributors: z.array(
    z.object({
      contributor_id: z.string().uuid(),
      display_name: z.string(),
      avatar_url: z.string().nullable(),
    }),
  ),
  /** Dashboard modal answers (format, days, length, vibe, extras), as-is. */
  options: z.record(z.string(), z.unknown()).optional(),
  callback_url: z.string(),
});
export type JobRequest = z.infer<typeof jobRequestSchema>;

export const jobAcceptedSchema = z.object({ engine_job_id: z.string().min(1) });

export const processingCallbackSchema = z.object({
  job_id: z.string().uuid(),
  status: z.literal("processing"),
  progress: z.number().min(0).max(100),
});

export const engineOutputSchema = z.object({
  kind: z.enum(["aftermovie", "reel"]),
  video_url: z.string().url(),
  thumbnail_url: z.string().url().nullable().optional(),
  duration_s: z.number().nullable().optional(),
  used_media_ids: z.array(z.string().uuid()).optional(),
  credited_contributor_ids: z.array(z.string().uuid()),
});
export type EngineOutput = z.infer<typeof engineOutputSchema>;

export const doneCallbackSchema = z.object({
  job_id: z.string().uuid(),
  status: z.literal("done"),
  outputs: z.array(engineOutputSchema).min(1),
});

export const failedCallbackSchema = z.object({
  job_id: z.string().uuid(),
  status: z.literal("failed"),
  error: z.string(),
});

export const callbackSchema = z.discriminatedUnion("status", [
  processingCallbackSchema,
  doneCallbackSchema,
  failedCallbackSchema,
]);
export type CallbackBody = z.infer<typeof callbackSchema>;
