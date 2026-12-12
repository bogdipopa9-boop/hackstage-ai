import { z } from "zod";
import { DISPLAY_NAME_MAX, DISPLAY_NAME_MIN } from "@/lib/limits";

export const updateMeSchema = z.object({
  display_name: z.string().trim().min(DISPLAY_NAME_MIN).max(DISPLAY_NAME_MAX).optional(),
  avatar_path: z.string().min(1).optional(),
  notify_email: z.string().trim().email().nullable().optional(),
  role: z.enum(["organizer", "marketing", "content", "other"]).optional(),
  onboarded: z.literal(true).optional(),
});
export type UpdateMeInput = z.infer<typeof updateMeSchema>;

export const avatarUploadSchema = z.object({
  mime_type: z.string().min(1).optional(),
});
export type AvatarUploadInput = z.infer<typeof avatarUploadSchema>;
