// Listing form (spec 05 Create listing / dashboard Listing tab): draft, validation, request body.

import type { CreateFestivalInput, UpdateFestivalInput } from "@/lib/validation/festivals";
import { findCity, foldName } from "./cities";

export type ListingDraft = {
  name: string;
  website_url: string;
  city: string;
  starts_on: string;
  ends_on: string;
  /** Storage path of a newly uploaded image (undefined = keep / none). */
  cover_path?: string;
  logo_path?: string;
};

export type ListingErrors = Partial<Record<"name" | "website_url" | "city" | "starts_on" | "ends_on", string>>;

export const EMPTY_LISTING: ListingDraft = { name: "", website_url: "", city: "", starts_on: "", ends_on: "" };

/** "beach-please.ro" -> "https://beach-please.ro"; invalid -> null. */
export function normalizeWebsite(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function validateListing(d: ListingDraft): ListingErrors {
  const e: ListingErrors = {};
  if (!d.name.trim()) e.name = "Add the festival name.";
  if (!normalizeWebsite(d.website_url)) e.website_url = "Add your website, e.g. beach-please.ro.";
  if (!d.city.trim()) e.city = "Pick a city.";
  if (!ISO.test(d.starts_on)) e.starts_on = "Pick the first day.";
  if (!ISO.test(d.ends_on)) e.ends_on = "Pick the last day.";
  else if (ISO.test(d.starts_on) && d.ends_on < d.starts_on) e.ends_on = "Ends before it starts.";
  return e;
}

/** POST /api/festivals body; lat/lng come from the built-in city list when the city matches. */
export function listingBody(d: ListingDraft): CreateFestivalInput {
  const city = findCity(d.city);
  return {
    name: d.name.trim(),
    website_url: normalizeWebsite(d.website_url) ?? d.website_url.trim(),
    city: city?.name ?? d.city.trim(),
    starts_on: d.starts_on,
    ends_on: d.ends_on,
    ...(d.cover_path ? { cover_path: d.cover_path } : {}),
    ...(d.logo_path ? { logo_path: d.logo_path } : {}),
    ...(city ? { lat: city.lat, lng: city.lng } : {}),
  };
}

/**
 * PATCH body: same fields. Coordinates only change with the city: an unchanged city keeps the
 * stored lat/lng (they may be the exact festival site), a listed new city sets its coordinates, and
 * an unlisted new city clears them (null) so the old pin does not stay behind.
 */
export function listingPatch(d: ListingDraft, previousCity?: string): UpdateFestivalInput {
  const body: UpdateFestivalInput = listingBody(d);
  delete body.lat;
  delete body.lng;
  if (previousCity !== undefined && foldName(body.city ?? "") === foldName(previousCity)) return body;
  const city = findCity(d.city);
  return city ? { ...body, lat: city.lat, lng: city.lng } : { ...body, lat: null, lng: null };
}
