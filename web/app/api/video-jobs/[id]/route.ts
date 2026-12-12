import { connection } from "next/server";
import { ApiError, handle, ok } from "@/lib/api/http";
import { requireOwner } from "@/lib/api/auth";
import { isUuid } from "@/lib/api/paths";
import { getJob } from "@/lib/data/jobs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  return handle(async () => {
    const { id } = await ctx.params;
    const job = isUuid(id) ? await getJob(id) : null;
    if (!job) throw new ApiError(404, "not_found", "Job not found");
    await requireOwner(job.festival_id);
    return ok(job);
  });
}
