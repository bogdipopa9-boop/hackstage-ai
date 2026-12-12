import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");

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

export const updateFestivalSchema = createFestivalSchema
  .partial()
  .extend({ is_published: z.boolean().optional() });
export type UpdateFestivalInput = z.infer<typeof updateFestivalSchema>;

export const coverUploadSchema = z.object({
  kind: z.enum(["cover", "logo"]),
  mime_type: z.string().min(1),
});
export type CoverUploadInput = z.infer<typeof coverUploadSchema>;

export const generateThemeSchema = z.object({
  hint: z.string().max(300).optional(),
});
export type GenerateThemeInput = z.infer<typeof generateThemeSchema>;
