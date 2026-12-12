import { ApiError } from "@/lib/api/http";
import { parseArtists, type Artist } from "@/lib/artists";
import { isUuid } from "@/lib/api/paths";
import { demoOwnFestivals, isDemoMode } from "@/lib/demo/festivals";
import { DEMO_ORG_USER_ID } from "@/lib/demo/org-session";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicUrl } from "@/lib/storage";
import { uniqueSlug } from "@/lib/slug";
import type { Festival, ThemeStatus } from "@/lib/types/db";
import type { Theme } from "@/lib/theme/schema";
import { festivalLogo, parseTheme } from "@/lib/theme/v2";
import type { CreateFestivalInput, UpdateFestivalInput } from "@/lib/validation/festivals";
import { todayISO } from "./dates";

export type FestivalListItem = {
  id: string;
  slug: string;
  name: string;
  cover_url: string | null;
  city: string;
  starts_on: string;
  ends_on: string;
  lat: number | null;
  lng: number | null;
  /** Logo drawn on the home card: the uploaded one, else the one found on the website (festivalLogo). Home list only. */
  brand_logo_url?: string | null;
};

export type PublicFestival = FestivalListItem & {
  website_url: string;
  logo_url: string | null;
  theme: unknown | null;
  theme_status: ThemeStatus;
  /** Line-up for the attendee's artist picker (parsed; [] when none). */
  artists: Artist[];
};

const covers = (path: string | null) => (path ? publicUrl("covers", path) : null);

/** Published festivals that have not ended, sorted by starts_on. */
export async function listPublishedFestivals(): Promise<FestivalListItem[]> {
  const { data, error } = await createAdminClient()
    .from("festivals")
    .select("id, slug, name, cover_path, logo_path, theme, city, starts_on, ends_on, lat, lng")
    .eq("is_published", true)
    .gte("ends_on", todayISO())
    .order("starts_on", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((f) => ({
    id: f.id,
    slug: f.slug,
    name: f.name,
    cover_url: covers(f.cover_path),
    city: f.city,
    starts_on: f.starts_on,
    ends_on: f.ends_on,
    lat: f.lat,
    lng: f.lng,
    brand_logo_url: festivalLogo(parseTheme(f.theme), covers(f.logo_path)),
  }));
}

function toPublic(f: Festival): PublicFestival {
  return {
    id: f.id,
    slug: f.slug,
    name: f.name,
    website_url: f.website_url,
    cover_url: covers(f.cover_path),
    logo_url: covers(f.logo_path),
    city: f.city,
    starts_on: f.starts_on,
    ends_on: f.ends_on,
    lat: f.lat,
    lng: f.lng,
    theme: f.theme,
    theme_status: f.theme_status,
    artists: parseArtists(f.artists),
  };
}

/** One published festival by uuid or slug; null if missing or unpublished. */
export async function getPublicFestival(idOrSlug: string): Promise<PublicFestival | null> {
  const { data, error } = await createAdminClient()
    .from("festivals")
    .select("*")
    .eq(isUuid(idOrSlug) ? "id" : "slug", idOrSlug)
    .eq("is_published", true)
    .maybeSingle();
  if (error) throw error;
  return data ? toPublic(data as Festival) : null;
}

export type OwnFestival = Festival & { cover_url: string | null; logo_url: string | null };

export async function listOwnFestivals(userId: string): Promise<OwnFestival[]> {
  // Demo mode: the demo organizer owns the built-in festivals.
  if (isDemoMode()) return userId === DEMO_ORG_USER_ID ? demoOwnFestivals(userId) : [];
  const { data, error } = await createAdminClient()
    .from("festivals")
    .select("*")
    .eq("owner_id", userId)
    .order("starts_on", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Festival[]).map((f) => ({
    ...f,
    cover_url: covers(f.cover_path),
    logo_url: covers(f.logo_path),
  }));
}

export async function createFestival(ownerId: string, input: CreateFestivalInput): Promise<Festival> {
  const db = createAdminClient();
  const slug = await uniqueSlug(input.name, async (s) => {
    const { data } = await db.from("festivals").select("id").eq("slug", s).maybeSingle();
    return !!data;
  });
  const { data, error } = await db
    .from("festivals")
    .insert({ ...input, slug, owner_id: ownerId })
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505") throw new ApiError(409, "conflict", "Slug taken, try again");
    throw error;
  }
  return data as Festival;
}

/** Columns PATCH may write: the validated body, with the line-up already built into Artist[]. */
export type FestivalPatch = Omit<UpdateFestivalInput, "artists"> & { theme?: Theme; artists?: Artist[] };

export async function updateFestival(id: string, patch: FestivalPatch): Promise<Festival> {
  const { data, error } = await createAdminClient()
    .from("festivals")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as Festival;
}

/** Writes festivals.artists only (used by the line-up extraction, so it never touches other columns). */
export async function saveFestivalArtists(id: string, artists: Artist[]): Promise<void> {
  const { error } = await createAdminClient().from("festivals").update({ artists }).eq("id", id);
  if (error) throw error;
}
