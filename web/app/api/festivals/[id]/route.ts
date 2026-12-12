import { connection } from "next/server";
import { ApiError, assertNotDemo, handle, ok, parseBody } from "@/lib/api/http";
import { requireOwner } from "@/lib/api/auth";
import { assertFestivalAsset } from "@/lib/api/paths";
import { buildArtists } from "@/lib/artists";
import { deleteFestival } from "@/lib/data/festival-delete";
import { getPublicFestival, updateFestival, type FestivalPatch } from "@/lib/data/festivals";
import { updateFestivalSchema } from "@/lib/validation/festivals";

// NOTE: Next.js treats `[id]` and `[slug]` at the same level as one segment, so a single `[id]`
// folder serves both: GET resolves a uuid or a slug (published festivals only); PATCH and DELETE need the uuid.

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  // Always dynamic (outside handle() so the prerender probe is not logged as an error).
  await connection();
  return handle(async () => {
    const { id } = await ctx.params;
    const festival = await getPublicFestival(id);
    if (!festival) throw new ApiError(404, "not_found", "Festival not found");
    return ok(festival);
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertNotDemo();
    const { id } = await ctx.params;
    const festival = await requireOwner(id);
    const { artists, ...body } = await parseBody(req, updateFestivalSchema);
    assertFestivalAsset(body.cover_path, festival.owner_id, festival.id);
    assertFestivalAsset(body.logo_path, festival.owner_id, festival.id);
    const starts = body.starts_on ?? festival.starts_on;
    const ends = body.ends_on ?? festival.ends_on;
    if (ends < starts) throw new ApiError(400, "validation", "ends_on is before starts_on");
    // An uploaded logo (logo_path) wins over the scraped theme.logoUrl when the page renders (lib/theme/v2.ts).
    const patch: FestivalPatch = { ...body };
    // The line-up arrives as names (+ photos); ids are built here, duplicates dropped (added 12 Dec).
    if (artists) patch.artists = buildArtists(artists);
    return ok(await updateFestival(festival.id, patch));
  });
}

/** Settings → Delete festival (added 12 Dec): the owner removes the festival, its clips, videos and files. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertNotDemo();
    const { id } = await ctx.params;
    const festival = await requireOwner(id);
    return ok({ deleted: true, ...(await deleteFestival(festival)) });
  });
}
