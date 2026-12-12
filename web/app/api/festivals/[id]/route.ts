import { connection } from "next/server";
import { ApiError, handle, ok, parseBody } from "@/lib/api/http";
import { requireOwner } from "@/lib/api/auth";
import { assertFestivalAsset } from "@/lib/api/paths";
import { getPublicFestival, updateFestival } from "@/lib/data/festivals";
import { themeWithLogo } from "@/lib/client/theme-edit";
import { publicUrl } from "@/lib/storage";
import { updateFestivalSchema } from "@/lib/validation/festivals";

// NOTE: Next.js treats `[id]` and `[slug]` at the same level as one segment, so a single `[id]`
// folder serves both: GET resolves a uuid or a slug (published festivals only); PATCH needs the uuid.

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
    const { id } = await ctx.params;
    const festival = await requireOwner(id);
    const body = await parseBody(req, updateFestivalSchema);
    assertFestivalAsset(body.cover_path, festival.owner_id, festival.id);
    assertFestivalAsset(body.logo_path, festival.owner_id, festival.id);
    const starts = body.starts_on ?? festival.starts_on;
    const ends = body.ends_on ?? festival.ends_on;
    if (ends < starts) throw new ApiError(400, "validation", "ends_on is before starts_on");
    // The page shows theme.logoUrl first, so a new logo also goes into the stored theme.
    const theme = body.logo_path ? themeWithLogo(festival.theme, publicUrl("covers", body.logo_path)) : null;
    return ok(await updateFestival(festival.id, theme ? { ...body, theme } : body));
  });
}
