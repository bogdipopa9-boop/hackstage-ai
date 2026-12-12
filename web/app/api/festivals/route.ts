import { after, connection } from "next/server";
import { ApiError, assertNotDemo, handle, ok, parseBody } from "@/lib/api/http";
import { requireFestivalAccount } from "@/lib/api/auth";
import { assertFestivalAsset } from "@/lib/api/paths";
import { createFestival, listPublishedFestivals } from "@/lib/data/festivals";
import { runArtistExtraction } from "@/lib/theme/artists";
import { runThemeGeneration } from "@/lib/theme/run";
import { createFestivalSchema } from "@/lib/validation/festivals";

export const maxDuration = 60;

export async function GET() {
  // Always dynamic (outside handle() so the prerender probe is not logged as an error).
  await connection();
  return handle(async () => {
    return ok(await listPublishedFestivals());
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    assertNotDemo();
    const { userId } = await requireFestivalAccount();
    const body = await parseBody(req, createFestivalSchema);
    if (body.ends_on < body.starts_on) throw new ApiError(400, "validation", "ends_on is before starts_on");
    assertFestivalAsset(body.cover_path, userId);
    assertFestivalAsset(body.logo_path, userId);
    const festival = await createFestival(userId, body);
    // Theme and line-up run side by side: the theme never waits on, or fails because of, the artists.
    after(async () => {
      const [theme, artists] = await Promise.allSettled([
        runThemeGeneration(festival.id),
        runArtistExtraction(festival.id),
      ]);
      if (theme.status === "rejected") console.error("theme generation failed", theme.reason);
      if (artists.status === "rejected") console.error("artist extraction failed", artists.reason);
    });
    return ok(festival, 201);
  });
}
