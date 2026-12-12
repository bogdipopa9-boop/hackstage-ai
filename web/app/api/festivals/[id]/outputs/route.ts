import { connection } from "next/server";
import { handle, ok } from "@/lib/api/http";
import { requireOwner } from "@/lib/api/auth";
import { listFestivalOutputs } from "@/lib/data/outputs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  return handle(async () => {
    const { id } = await ctx.params;
    await requireOwner(id);
    return ok(await listFestivalOutputs(id));
  });
}
