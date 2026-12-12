import { z } from "zod";

export const createVideoJobSchema = z.object({
  kind: z.enum(["aftermovie", "reel"]),
  media_ids: z.array(z.string().uuid()).min(1).optional(),
});
export type CreateVideoJobInput = z.infer<typeof createVideoJobSchema>;
