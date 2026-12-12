import { api } from "./api";
import { browserClient } from "./session";
import { downscaleImage } from "./downscale";
import { normalizeMime } from "./media-store";

export const LISTING_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const COVER_EDGE = 2048;

/**
 * Cover or logo -> bucket `covers` via POST /api/org/cover-upload (path under org-uploads/{user}/).
 * Covers are downscaled to 2048 px JPEG; logos are kept as-is so PNG transparency survives.
 */
export async function uploadListingImage(kind: "cover" | "logo", input: File): Promise<{ path: string }> {
  const mime0 = normalizeMime(input.type, input.name);
  if (!(LISTING_IMAGE_TYPES as readonly string[]).includes(mime0)) throw new Error("Use a JPG, PNG or WebP image.");
  const file = kind === "cover" ? (await downscaleImage(input, COVER_EDGE)).file : input;
  const mime = normalizeMime(file.type, file.name) || mime0;
  const target = await api<{ path: string; token: string }>("/api/org/cover-upload", {
    method: "POST",
    body: { kind, mime_type: mime },
  });
  // Checked after the request so demo mode (no Supabase) shows the server's 409 demo_mode message.
  const sb = browserClient();
  if (!sb) throw new Error("Supabase is not configured");
  const { error } = await sb.storage.from("covers").uploadToSignedUrl(target.path, target.token, file, { contentType: mime });
  if (error) throw error;
  return { path: target.path };
}
