import { z } from "zod";
import { DISPLAY_NAME_MAX, DISPLAY_NAME_MIN, IMAGE_MIME_TYPES } from "@/lib/limits";

export const updateMeSchema = z.object({
  display_name: z.string().trim().min(DISPLAY_NAME_MIN).max(DISPLAY_NAME_MAX).optional(),
  avatar_path: z.string().min(1).optional(),
  notify_email: z.string().trim().email().nullable().optional(),
  role: z.enum(["organizer", "marketing", "content", "other"]).optional(),
  onboarded: z.literal(true).optional(),
  // Fan settings toggles (/me/settings, 0008_fan_settings.sql).
  notify_festival_start: z.boolean().optional(),
  notify_nearby: z.boolean().optional(),
  credit_name: z.boolean().optional(),
  credit_photo: z.boolean().optional(),
});
export type UpdateMeInput = z.infer<typeof updateMeSchema>;

/** POST /api/me/role: the answer to "How are you using CrowdCut?". */
export const chooseKindSchema = z.object({ kind: z.enum(["attendee", "festival"]) });
export type ChooseKindInput = z.infer<typeof chooseKindSchema>;

/** Photo types only; the `avatars` bucket enforces the same list (0004_hardening.sql). */
export const avatarUploadSchema = z.object({
  mime_type: z.enum(IMAGE_MIME_TYPES).optional(),
});
export type AvatarUploadInput = z.infer<typeof avatarUploadSchema>;
