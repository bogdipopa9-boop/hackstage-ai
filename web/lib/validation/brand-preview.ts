import { z } from "zod";
import { normalizeWebsite } from "./website";

/**
 * POST /api/org/brand-preview body: the website as typed. A bare "beach-please.ro" becomes
 * "https://beach-please.ro/" (same as the listing form's website_url).
 */
export const brandPreviewSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1)
    .max(2048)
    .transform((raw, ctx) => {
      const url = normalizeWebsite(raw);
      if (!url) {
        ctx.addIssue({ code: "custom", message: "expected a website, e.g. beach-please.ro" });
        return z.NEVER;
      }
      return url;
    }),
});
export type BrandPreviewInput = z.infer<typeof brandPreviewSchema>;
