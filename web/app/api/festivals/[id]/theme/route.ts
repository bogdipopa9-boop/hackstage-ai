import { assertNotDemo, handle, ok, parseBody } from "@/lib/api/http";
import { requireOwner } from "@/lib/api/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { ThemeSchema } from "@/lib/theme/schema";

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertNotDemo();
    const { id } = await ctx.params;
    await requireOwner(id);
    const theme = await parseBody(req, ThemeSchema);
    const { error } = await createAdminClient()
      .from("festivals")
      .update({ theme, theme_status: "ready" })
      .eq("id", id);
    if (error) throw error;
    return ok({ theme_status: "ready", theme });
  });
}
