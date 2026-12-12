import { z } from "zod";

/** Answers of the 6-step dashboard modal (spec 05); passed to the engine as-is. */
export const jobOptionsSchema = z.record(z.string(), z.unknown());

export const createVideoJobSchema = z.object({
  kind: z.enum(["aftermovie", "reel"]),
  media_ids: z.array(z.string().uuid()).min(1).optional(),
  options: jobOptionsSchema.optional(),
});
export type CreateVideoJobInput = z.infer<typeof createVideoJobSchema>;
