import { handle, ok, parseBody } from "@/lib/api/http";
import { requireFestivalAccount } from "@/lib/api/auth";
import { brandPreviewResult } from "@/lib/client/brand-preview";
import { extractSite } from "@/lib/theme/extract";
import { brandPreviewSchema } from "@/lib/validation/brand-preview";

export const maxDuration = 30;

/**
 * Read-only preview of a festival website's logo and brand colour (Create listing, before the
 * festival exists). Writes nothing, so it also answers in demo mode. No LLM, no database.
 */
export async function POST(req: Request) {
  return handle(async () => {
    await requireFestivalAccount();
    const { url } = await parseBody(req, brandPreviewSchema);
    return ok(brandPreviewResult(await extractSite(url)));
  });
}
