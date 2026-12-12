import { assertNotDemo, handle, ok, parseBody } from "@/lib/api/http";
import { requireUser } from "@/lib/api/auth";
import { createSignedUpload, extFromMime } from "@/lib/storage";
import { avatarUploadSchema } from "@/lib/validation/me";

export async function POST(req: Request) {
  return handle(async () => {
    assertNotDemo();
    const { userId } = await requireUser();
    const text = await req.clone().text();
    const body = text.trim() ? await parseBody(req, avatarUploadSchema) : {};
    const ext = body.mime_type ? extFromMime(body.mime_type) : "jpg";
    return ok(await createSignedUpload("avatars", `${userId}/${crypto.randomUUID()}.${ext}`));
  });
}
