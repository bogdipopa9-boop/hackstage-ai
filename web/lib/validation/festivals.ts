import { z } from "zod";
import { ArtistInputSchema, MAX_ARTISTS } from "@/lib/artists";
import { IMAGE_MIME_TYPES } from "@/lib/limits";

/** True for a real calendar date in YYYY-MM-DD (rejects 2026-02-30, 2026-13-01). */
export function isCalendarDate(s: string): boolean {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD")
  .refine(isCalendarDate, "not a real date");

export const createFestivalSchema = z.object({
  name: z.string().trim().min(1).max(120),
  website_url: z.string().trim().url(),
  cover_path: z.string().min(1).optional(),
  logo_path: z.string().min(1).optional(),
  city: z.string().trim().min(1).max(120),
  starts_on: isoDate,
  ends_on: isoDate,
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});
export type CreateFestivalInput = z.infer<typeof createFestivalSchema>;

/**
 * PATCH: every field optional; lat/lng may also be null to clear the location.
 * `artists` (added 12 Dec) replaces the line-up: names + optional https photos; the server builds
 * the ids and removes duplicates (lib/artists.ts buildArtists).
 */
export const updateFestivalSchema = createFestivalSchema.partial().extend({
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  is_published: z.boolean().optional(),
  artists: z.array(ArtistInputSchema).max(MAX_ARTISTS).optional(),
});
export type UpdateFestivalInput = z.infer<typeof updateFestivalSchema>;

/** Types the `covers` bucket accepts (0004_hardening.sql): photos, plus SVG for logos. */
export const COVER_MIME_TYPES = [...IMAGE_MIME_TYPES, "image/svg+xml"] as const;

export const coverUploadSchema = z.object({
  kind: z.enum(["cover", "logo"]),
  mime_type: z.enum(COVER_MIME_TYPES),
});
export type CoverUploadInput = z.infer<typeof coverUploadSchema>;

export const generateThemeSchema = z.object({
  hint: z.string().max(300).optional(),
});
export type GenerateThemeInput = z.infer<typeof generateThemeSchema>;
