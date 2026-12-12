import { ApiError } from "@/lib/api/http";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID_RE.test(s);

function safe(path: string): boolean {
  return !path.includes("..") && !path.includes("//") && !path.startsWith("/");
}

/** True if `path` is inside `prefix` (a folder prefix ending in "/") and has no traversal. */
export function pathUnder(path: string, prefix: string): boolean {
  return safe(path) && path.startsWith(prefix) && path.length > prefix.length;
}

/**
 * Cover/logo paths the caller may attach to a festival.
 * The cover-upload endpoint issues paths under `org-uploads/${userId}/` because the festival
 * does not exist yet at upload time; once it exists, `${festivalId}/` is also accepted.
 * Anything else (another user's folder, another festival) is rejected.
 */
export function isAllowedFestivalAsset(path: string, userId: string, festivalId?: string): boolean {
  if (pathUnder(path, `org-uploads/${userId}/`)) return true;
  return festivalId ? pathUnder(path, `${festivalId}/`) : false;
}

export function assertFestivalAsset(path: string | undefined, userId: string, festivalId?: string) {
  if (path !== undefined && !isAllowedFestivalAsset(path, userId, festivalId)) {
    throw new ApiError(403, "forbidden", "Upload path not allowed");
  }
}

/** Avatar paths must live in the caller's own folder `${userId}/`. */
export function isAllowedAvatarPath(path: string, userId: string): boolean {
  return pathUnder(path, `${userId}/`);
}
