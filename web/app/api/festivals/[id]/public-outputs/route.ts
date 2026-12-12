import { connection } from "next/server";
import { ApiError, handle, ok } from "@/lib/api/http";
import { getPublicFestival } from "@/lib/data/festivals";
import { listPublicOutputs } from "@/lib/data/outputs";

// `[id]` also serves slugs (see ../route.ts): the festival is resolved by uuid or slug.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  return handle(async () => {
    const { id } = await ctx.params;
    const festival = await getPublicFestival(id);
    if (!festival) throw new ApiError(404, "not_found", "Festival not found");
    return ok(await listPublicOutputs(festival.id));
  });
}
