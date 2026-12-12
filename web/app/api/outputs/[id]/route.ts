import { ApiError, assertNotDemo, handle, ok, parseBody } from "@/lib/api/http";
import { requireOwner } from "@/lib/api/auth";
import { isUuid } from "@/lib/api/paths";
import { getOutputRow, setOutputPublic } from "@/lib/data/outputs";
import { updateOutputSchema } from "@/lib/validation/outputs";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertNotDemo();
    const { id } = await ctx.params;
    const row = isUuid(id) ? await getOutputRow(id) : null;
    if (!row) throw new ApiError(404, "not_found", "Output not found");
    await requireOwner(row.festival_id);
    const body = await parseBody(req, updateOutputSchema);
    return ok(await setOutputPublic(row.id, body.is_public));
  });
}
