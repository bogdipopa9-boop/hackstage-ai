import { handle, ok, parseBody } from "@/lib/api/http";
import { requireUser } from "@/lib/api/auth";
import { startSubmission } from "@/lib/data/submissions";
import { createSubmissionSchema } from "@/lib/validation/submissions";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    const { userId, profile } = await requireUser();
    await parseBody(req, createSubmissionSchema); // consent must be literally true
    return ok(await startSubmission(userId, profile, id), 201);
  });
}
