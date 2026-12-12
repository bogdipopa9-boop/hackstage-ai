import { ApiError, assertNotDemo, handle, ok } from "@/lib/api/http";
import { requireOwner } from "@/lib/api/auth";
import { isUuid } from "@/lib/api/paths";
import { getJob, getJobRow, resetFailedJob } from "@/lib/data/jobs";
import { sendJob } from "@/lib/engine/client";

export const maxDuration = 60;

/** `:id` is the video job id. Only failed jobs can be retried. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertNotDemo();
    const { id } = await ctx.params;
    const job = isUuid(id) ? await getJobRow(id) : null;
    if (!job) throw new ApiError(404, "not_found", "Job not found");
    await requireOwner(job.festival_id);
    if (!(await resetFailedJob(job.id))) {
      throw new ApiError(409, "conflict", "Only failed jobs can be retried");
    }
    await sendJob(job.id);
    return ok(await getJob(job.id));
  });
}
