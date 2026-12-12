import { z } from "zod";
import {
  IMAGE_MIME_TYPES,
  MAX_FILES_PER_SUBMISSION,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_SECONDS,
  VIDEO_MIME_TYPES,
} from "@/lib/limits";
import { ARTIST_ID_RE, MAX_ARTIST_NAME } from "@/lib/artists";
import { isValidTrim } from "@/lib/trim";

export const mediaFileSchema = z
  .object({
    type: z.enum(["video", "image"]),
    mime_type: z.string(),
    size_bytes: z.number().int().positive(),
    duration_s: z.number().nonnegative().optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    /** Trim as metadata (videos only): kept part in seconds, 0 ≤ start < end ≤ duration_s. */
    trim_start_s: z.number().nonnegative().nullable().optional(),
    trim_end_s: z.number().nonnegative().nullable().optional(),
    /** Who the clip shows: an id from the festival's artists (checked by the server), null = not sure. */
    artist_id: z.string().max(MAX_ARTIST_NAME + 8).regex(ARTIST_ID_RE).nullable().optional(),
  })
  .superRefine((f, ctx) => {
    const isVideo = f.type === "video";
    const allowed: readonly string[] = isVideo ? VIDEO_MIME_TYPES : IMAGE_MIME_TYPES;
    if (!allowed.includes(f.mime_type)) {
      ctx.addIssue({ code: "custom", path: ["mime_type"], message: "unsupported file type" });
    }
    if (f.size_bytes > (isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) {
      ctx.addIssue({ code: "custom", path: ["size_bytes"], message: "file too large" });
    }
    if (isVideo && f.duration_s !== undefined && f.duration_s > MAX_VIDEO_SECONDS) {
      ctx.addIssue({ code: "custom", path: ["duration_s"], message: "video too long" });
    }
    const start = f.trim_start_s ?? null;
    const end = f.trim_end_s ?? null;
    if (start !== null || end !== null) {
      if (!isVideo) {
        ctx.addIssue({ code: "custom", path: ["trim_start_s"], message: "only videos can be trimmed" });
      } else if (start === null || end === null) {
        ctx.addIssue({ code: "custom", path: [start === null ? "trim_start_s" : "trim_end_s"], message: "send both trim values" });
      } else if (f.duration_s === undefined) {
        ctx.addIssue({ code: "custom", path: ["duration_s"], message: "duration_s is required with a trim" });
      } else if (!isValidTrim(start, end, f.duration_s)) {
        ctx.addIssue({ code: "custom", path: ["trim_end_s"], message: "trim must satisfy 0 ≤ start < end ≤ duration_s" });
      }
    }
  });

export const registerMediaSchema = z.object({
  files: z.array(mediaFileSchema).min(1).max(MAX_FILES_PER_SUBMISSION),
});
export type RegisterMediaInput = z.infer<typeof registerMediaSchema>;
export type MediaFileInput = z.infer<typeof mediaFileSchema>;
