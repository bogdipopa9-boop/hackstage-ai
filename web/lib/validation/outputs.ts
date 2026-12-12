import { z } from "zod";

export const updateOutputSchema = z.object({
  is_public: z.boolean(),
});
export type UpdateOutputInput = z.infer<typeof updateOutputSchema>;
