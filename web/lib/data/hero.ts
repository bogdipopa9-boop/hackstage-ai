import { DEMO_FESTIVALS, isDemoMode } from "@/lib/demo/festivals";
import { listPublishedFestivals } from "./festivals";

/**
 * Crowd photo for the sign-up / log-in hero (V2SignUp). There is no stock image in the repo, so use the
 * first festival cover: a published one, or a built-in one in demo mode. null = plain black.
 */
export async function authHeroUrl(): Promise<string | null> {
  if (isDemoMode()) return DEMO_FESTIVALS.find((f) => f.cover_url)?.cover_url ?? null;
  try {
    return (await listPublishedFestivals()).find((f) => f.cover_url)?.cover_url ?? null;
  } catch {
    return null;
  }
}
