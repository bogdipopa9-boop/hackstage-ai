import { createAdminClient } from "@/lib/supabase/admin";

export type Bucket = "covers" | "avatars" | "media" | "outputs";

const EXT: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/heic": "heic",
  "image/webp": "webp",
};

export function extFromMime(mime: string): string {
  return EXT[mime.toLowerCase()] ?? "bin";
}

export function publicUrl(bucket: Bucket, path: string): string {
  return createAdminClient().storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

export async function signedUrl(bucket: Bucket, path: string, seconds: number): Promise<string> {
  const { data, error } = await createAdminClient().storage.from(bucket).createSignedUrl(path, seconds);
  if (error || !data) throw new Error(`signedUrl failed: ${error?.message ?? "unknown"}`);
  return data.signedUrl;
}

export async function createSignedUpload(
  bucket: Bucket,
  path: string,
): Promise<{ path: string; signed_url: string; token: string }> {
  // upsert: a retry after a lost response (the bytes did arrive) overwrites instead of failing "already exists".
  const { data, error } = await createAdminClient().storage.from(bucket).createSignedUploadUrl(path, { upsert: true });
  if (error || !data) throw new Error(`createSignedUpload failed: ${error?.message ?? "unknown"}`);
  return { path: data.path, signed_url: data.signedUrl, token: data.token };
}

/** Removes objects in batches of 100. Paths that are already gone are fine (Storage ignores them). */
export async function removeObjects(bucket: Bucket, paths: readonly string[]): Promise<void> {
  const db = createAdminClient();
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await db.storage.from(bucket).remove(paths.slice(i, i + 100));
    if (error) throw error;
  }
}

/** File paths directly inside a folder (one level, no subfolders). */
export async function listFolder(bucket: Bucket, folder: string): Promise<string[]> {
  const { data, error } = await createAdminClient().storage.from(bucket).list(folder, { limit: 1000 });
  if (error) throw error;
  // Subfolders come back with a null id.
  return (data ?? []).filter((o) => o.id !== null).map((o) => `${folder}/${o.name}`);
}
