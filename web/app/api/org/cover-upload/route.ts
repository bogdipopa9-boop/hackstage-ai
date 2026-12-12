import { assertNotDemo, handle, ok, parseBody } from "@/lib/api/http";
import { requireFestivalAccount } from "@/lib/api/auth";
import { createSignedUpload, extFromMime } from "@/lib/storage";
import { coverUploadSchema } from "@/lib/validation/festivals";

export async function POST(req: Request) {
  return handle(async () => {
    assertNotDemo();
    const { userId } = await requireFestivalAccount();
    const { mime_type } = await parseBody(req, coverUploadSchema);
    // The festival may not exist yet, so uploads go under org-uploads/{userId}/; festival
    // create/patch accept exactly that prefix (see lib/api/paths.ts).
    const path = `org-uploads/${userId}/${crypto.randomUUID()}.${extFromMime(mime_type)}`;
    return ok(await createSignedUpload("covers", path));
  });
}
