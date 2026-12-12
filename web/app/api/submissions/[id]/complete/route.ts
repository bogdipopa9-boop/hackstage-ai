import { handle, ok, parseBody } from "@/lib/api/http";
import { requireUser } from "@/lib/api/auth";
import { completeSubmission } from "@/lib/data/submissions";
import { completeSubmissionSchema } from "@/lib/validation/submissions";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    const { userId } = await requireUser();
    const { uploaded_media_ids } = await parseBody(req, completeSubmissionSchema);
    return ok(await completeSubmission(userId, id, uploaded_media_ids));
  });
}
