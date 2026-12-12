import { handle, ok, parseBody } from "@/lib/api/http";
import { requireUser } from "@/lib/api/auth";
import { registerMedia } from "@/lib/data/submissions";
import { registerMediaSchema } from "@/lib/validation/media";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    const { userId } = await requireUser();
    const { files } = await parseBody(req, registerMediaSchema);
    return ok(await registerMedia(userId, id, files));
  });
}
