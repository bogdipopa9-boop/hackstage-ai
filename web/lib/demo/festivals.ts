// Demo mode: with no Supabase env the app still runs locally with three built-in festivals, so the
// camera, review and trim screens can be tried on a laptop or phone. Uploads are simulated (see
// lib/client/upload.ts) and organizer pages keep their "not configured" notice. The same records
// seed a real Supabase project (scripts/seed.mjs).

import { isSupabaseConfigured } from "@/lib/env";
import { parseArtists } from "@/lib/artists";
import type { FestivalListItem, PublicFestival } from "@/lib/data/festivals";
import data from "./festivals.json";

/** True when there is no Supabase project: the app serves the demo festivals instead. */
export function isDemoMode(): boolean {
  return !isSupabaseConfigured();
}

export const DEMO_FESTIVALS: PublicFestival[] = data.festivals.map((f) => ({
  id: f.id,
  slug: f.slug,
  name: f.name,
  website_url: f.website_url,
  cover_url: f.cover_url,
  logo_url: null,
  city: f.city,
  starts_on: f.starts_on,
  ends_on: f.ends_on,
  lat: f.lat,
  lng: f.lng,
  theme: f.theme,
  theme_status: "ready",
  artists: parseArtists(f.artists),
}));

export function demoFestivalList(): FestivalListItem[] {
  return [...DEMO_FESTIVALS]
    .sort((a, b) => a.starts_on.localeCompare(b.starts_on))
    .map(({ id, slug, name, cover_url, city, starts_on, ends_on, lat, lng }) => ({
      id,
      slug,
      name,
      cover_url,
      city,
      starts_on,
      ends_on,
      lat,
      lng,
    }));
}

export function demoFestival(idOrSlug: string): PublicFestival | null {
  return DEMO_FESTIVALS.find((f) => f.slug === idOrSlug || f.id === idOrSlug) ?? null;
}
