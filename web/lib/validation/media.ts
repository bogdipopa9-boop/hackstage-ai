import { z } from "zod";
import {
  IMAGE_MIME_TYPES,
  MAX_FILES_PER_SUBMISSION,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_SECONDS,
  VIDEO_MIME_TYPES,
} from "@/lib/limits";

export const mediaFileSchema = z
  .object({
    type: z.enum(["video", "image"]),
    mime_type: z.string(),
    size_bytes: z.number().int().positive(),
    duration_s: z.number().nonnegative().optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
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
  });

export const registerMediaSchema = z.object({
  files: z.array(mediaFileSchema).min(1).max(MAX_FILES_PER_SUBMISSION),
});
export type RegisterMediaInput = z.infer<typeof registerMediaSchema>;
export type MediaFileInput = z.infer<typeof mediaFileSchema>;
