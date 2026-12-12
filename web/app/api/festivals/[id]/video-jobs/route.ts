import { connection } from "next/server";
import { assertNotDemo, handle, ok, parseBody } from "@/lib/api/http";
import { requireOwner } from "@/lib/api/auth";
import { createJob, getJob, listJobs } from "@/lib/data/jobs";
import { sendJob } from "@/lib/engine/client";
import { createVideoJobSchema } from "@/lib/validation/jobs";

// The mock engine runs ~10 s inside after(); a real engine call is awaited inline.
export const maxDuration = 60;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  return handle(async () => {
    const { id } = await ctx.params;
    await requireOwner(id);
    return ok(await listJobs(id));
  });
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertNotDemo();
    const { id } = await ctx.params;
    const festival = await requireOwner(id);
    const body = await parseBody(req, createVideoJobSchema);
    const job = await createJob(festival, body);
    await sendJob(job.id);
    return ok(await getJob(job.id), 201);
  });
}
