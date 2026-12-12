import { handle, ok } from "@/lib/api/http";
import { requireUser } from "@/lib/api/auth";
import { deleteMyMedia } from "@/lib/data/me";

export async function DELETE() {
  return handle(async () => {
    const { userId } = await requireUser();
    return ok(await deleteMyMedia(userId));
  });
}
