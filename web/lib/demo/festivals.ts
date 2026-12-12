// Demo mode: with no Supabase env the app still runs locally with three built-in festivals, so the
// camera, review and trim screens can be tried on a laptop or phone. Uploads are simulated (see
// lib/client/upload.ts). Organizers sign in with any email (lib/demo/org-session.ts) and own these
// festivals; their changes are refused with a "demo mode" message. The same records seed a real
// Supabase project (scripts/seed.mjs).

import { isSupabaseConfigured } from "@/lib/env";
import { parseArtists } from "@/lib/artists";
import type { FestivalListItem, OwnFestival, PublicFestival } from "@/lib/data/festivals";
import { festivalLogo, parseTheme } from "@/lib/theme/v2";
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
    .map(({ id, slug, name, cover_url, logo_url, theme, city, starts_on, ends_on, lat, lng }) => ({
      id,
      slug,
      name,
      cover_url,
      city,
      starts_on,
      ends_on,
      lat,
      lng,
      brand_logo_url: festivalLogo(parseTheme(theme), logo_url),
    }));
}

export function demoFestival(idOrSlug: string): PublicFestival | null {
  return DEMO_FESTIVALS.find((f) => f.slug === idOrSlug || f.id === idOrSlug) ?? null;
}

/** The demo festivals as the demo organizer's own rows (published, theme ready), newest first like listOwnFestivals. */
export function demoOwnFestivals(ownerId: string): OwnFestival[] {
  return [...DEMO_FESTIVALS]
    .sort((a, b) => b.starts_on.localeCompare(a.starts_on))
    .map((f) => ({
      id: f.id,
      owner_id: ownerId,
      slug: f.slug,
      name: f.name,
      website_url: f.website_url,
      cover_path: null,
      logo_path: null,
      cover_url: f.cover_url,
      logo_url: f.logo_url,
      city: f.city,
      starts_on: f.starts_on,
      ends_on: f.ends_on,
      lat: f.lat,
      lng: f.lng,
      theme: f.theme,
      theme_status: "ready",
      theme_source: null,
      artists: f.artists,
      is_published: true,
      created_at: "2026-12-12T00:00:00.000Z",
    }));
}
