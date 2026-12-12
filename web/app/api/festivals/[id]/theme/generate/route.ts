import { assertNotDemo, handle, ok, parseBody } from "@/lib/api/http";
import { requireOwner } from "@/lib/api/auth";
import { generateThemeSchema } from "@/lib/validation/festivals";
import { runThemeGeneration } from "@/lib/theme/run";

export const maxDuration = 60;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertNotDemo();
    const { id } = await ctx.params;
    await requireOwner(id);
    const text = await req.clone().text();
    const body = text.trim() ? await parseBody(req, generateThemeSchema) : {};
    const result = await runThemeGeneration(id, body.hint);
    return ok(result);
  });
}
