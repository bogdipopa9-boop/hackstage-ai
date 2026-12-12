import { z } from "zod";

export const createSubmissionSchema = z.object({
  consent: z.literal(true),
  consent_text: z.string().min(1),
});
export type CreateSubmissionInput = z.infer<typeof createSubmissionSchema>;

export const completeSubmissionSchema = z.object({
  uploaded_media_ids: z.array(z.string().uuid()),
});
export type CompleteSubmissionInput = z.infer<typeof completeSubmissionSchema>;

export const updateMediaSchema = z.object({
  status: z.enum(["uploaded", "hidden"]),
});
export type UpdateMediaInput = z.infer<typeof updateMediaSchema>;
