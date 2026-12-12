import { connection } from "next/server";
import { z } from "zod";
import { handle, ok } from "@/lib/api/http";
import { requireOwner } from "@/lib/api/auth";
import { listFestivalMedia } from "@/lib/data/media";

const querySchema = z.object({
  // No `pending_upload`: those objects may not exist yet, and signing a missing object fails the whole page.
  status: z.enum(["uploaded", "approved", "hidden"]).optional(),
  type: z.enum(["video", "image"]).optional(),
  cursor: z.string().optional(),
});

/** Returns `{ items, next_cursor }` (an array alone cannot carry the cursor). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  // Always dynamic (outside handle() so the prerender probe is not logged as an error).
  await connection();
  return handle(async () => {
    const { id } = await ctx.params;
    await requireOwner(id);
    const sp = new URL(req.url).searchParams;
    const q = querySchema.parse({
      status: sp.get("status") ?? undefined,
      type: sp.get("type") ?? undefined,
      cursor: sp.get("cursor") ?? undefined,
    });
    return ok(await listFestivalMedia(id, q));
  });
}
