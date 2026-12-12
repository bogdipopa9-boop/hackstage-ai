import { connection } from "next/server";
import { ApiError, assertNotDemo, handle, ok, parseBody } from "@/lib/api/http";
import { requireUser } from "@/lib/api/auth";
import { isAllowedAvatarPath } from "@/lib/api/paths";
import { deleteMe, getMe, updateMe } from "@/lib/data/me";
import { updateMeSchema } from "@/lib/validation/me";

export async function GET() {
  // Always dynamic (outside handle() so the prerender probe is not logged as an error).
  await connection();
  return handle(async () => {
    const { userId } = await requireUser();
    return ok(await getMe(userId));
  });
}

export async function PUT(req: Request) {
  return handle(async () => {
    assertNotDemo();
    const { userId } = await requireUser();
    const body = await parseBody(req, updateMeSchema);
    if (body.avatar_path !== undefined && !isAllowedAvatarPath(body.avatar_path, userId)) {
      throw new ApiError(403, "forbidden", "Avatar path must be in your own folder");
    }
    return ok(await updateMe(userId, body));
  });
}

export async function DELETE() {
  return handle(async () => {
    const { userId } = await requireUser();
    await deleteMe(userId);
    return ok({ deleted: true });
  });
}
