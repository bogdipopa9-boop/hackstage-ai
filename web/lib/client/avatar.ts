import { downscaleImage } from "./downscale";
import { normalizeMime } from "./media-store";
import { api } from "./api";
import { browserClient, ensureSession } from "./session";
import type { Me } from "@/lib/data/me";

const AVATAR_EDGE = 1024;

/** Avatar photo -> bucket `avatars` via a signed upload URL, then saved with PUT /api/me (spec 07). */
export async function uploadAvatar(input: File): Promise<Me> {
  const sb = browserClient();
  // Demo mode (no Supabase): no session; the request below answers 409 demo_mode for the screen to show.
  if (sb) await ensureSession();
  const { file } = await downscaleImage(input, AVATAR_EDGE);
  const mime = normalizeMime(file.type, file.name) || "image/jpeg";
  const target = await api<{ path: string; token: string }>("/api/me/avatar-upload", {
    method: "POST",
    body: { mime_type: mime },
  });
  if (!sb) throw new Error("Supabase is not configured");
  const { error } = await sb.storage.from("avatars").uploadToSignedUrl(target.path, target.token, file, {
    contentType: mime,
  });
  if (error) throw error;
  return api<Me>("/api/me", { method: "PUT", body: { avatar_path: target.path } });
}
