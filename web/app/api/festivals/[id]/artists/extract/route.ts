import { assertNotDemo, handle, ok } from "@/lib/api/http";
import { requireOwner } from "@/lib/api/auth";
import { runArtistExtraction } from "@/lib/theme/artists";

// Two Firecrawl reads (≤ 15 s each) + one Claude call (≤ 25 s).
export const maxDuration = 60;

/**
 * POST /api/festivals/:id/artists/extract (owner, added 12 Dec): reads the line-up from the
 * festival's website and merges it into festivals.artists. Returns `{ artists, found }`;
 * `found: 0` means no line-up was found and nothing changed.
 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertNotDemo();
    const { id } = await ctx.params;
    const festival = await requireOwner(id);
    return ok(await runArtistExtraction(festival.id));
  });
}
