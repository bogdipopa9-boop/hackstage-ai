import { ApiError, assertNotDemo, handle, ok, parseBody } from "@/lib/api/http";
import { requireOwner } from "@/lib/api/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { updateMediaSchema } from "@/lib/validation/submissions";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertNotDemo();
    const { id } = await ctx.params;
    const body = await parseBody(req, updateMediaSchema);
    const db = createAdminClient();
    const { data: media } = await db.from("media").select("id, festival_id, status").eq("id", id).maybeSingle();
    if (!media) throw new ApiError(404, "not_found", "Media not found");
    await requireOwner(media.festival_id); // ownership comes from the row, never the body
    if (media.status === "pending_upload") {
      throw new ApiError(409, "conflict", "Upload not finished");
    }
    const { error } = await db.from("media").update({ status: body.status }).eq("id", id);
    if (error) throw error;
    return ok({ id, status: body.status });
  });
}
