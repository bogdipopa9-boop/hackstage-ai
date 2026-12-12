// A festival's line-up (festivals.artists, migration 0005). Fans pick who they filmed; the video
// engine cuts reels per artist. Pure helpers: safe on the server, the client and in tests.

import { z } from "zod";
import { slugify } from "@/lib/slug";

export const MAX_ARTISTS = 200;
export const MAX_ARTIST_NAME = 80;

/** a-z0-9 words joined by single dashes (what slugify produces). */
export const ARTIST_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isHttpsUrl(s: string): boolean {
  try {
    return new URL(s).protocol === "https:";
  } catch {
    return false;
  }
}

const httpsUrl = z.string().max(2000).refine(isHttpsUrl, "expected an absolute https URL");
const artistName = z.string().trim().min(1).max(MAX_ARTIST_NAME);

export const ArtistSchema = z.object({
  /** Slug of the name, unique within the festival. */
  id: z.string().max(MAX_ARTIST_NAME + 8).regex(ARTIST_ID_RE),
  name: artistName,
  image_url: httpsUrl.nullable(),
});
export type Artist = z.infer<typeof ArtistSchema>;

export const ArtistListSchema = z
  .array(ArtistSchema)
  .max(MAX_ARTISTS)
  .refine((list) => new Set(list.map((a) => a.id)).size === list.length, "artist ids must be unique");

/** What an organizer sends (PATCH /api/festivals/:id): the server builds the ids. */
export const ArtistInputSchema = z.object({
  name: artistName,
  image_url: httpsUrl.nullable().optional(),
});
export type ArtistInput = z.infer<typeof ArtistInputSchema>;

/** Whitespace collapsed and trimmed. */
export function cleanName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

/** Case- and width-insensitive key used to spot duplicates ("DJ SNAKE" = "dj snake"). */
export function nameKey(name: string): string {
  return cleanName(name).normalize("NFKC").toLocaleLowerCase("en");
}

/** Slug id for a name, made unique against `taken` with -2, -3… (and added to it). */
export function artistId(name: string, taken: Set<string>): string {
  const base = slugify(name).slice(0, MAX_ARTIST_NAME).replace(/-+$/, "") || "artist";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

/**
 * Names (+ optional photos) to a clean line-up: names trimmed (cut at 80 chars), empty ones dropped,
 * duplicates removed case-insensitively (the first wins; a later copy may give it a missing photo),
 * non-https photos dropped, capped at 200, ids built from the names in order.
 */
export function buildArtists(inputs: readonly { name: string; image_url?: string | null }[]): Artist[] {
  const byKey = new Map<string, { name: string; image_url: string | null }>();
  for (const input of inputs) {
    const name = cleanName(input.name ?? "").slice(0, MAX_ARTIST_NAME).trim();
    if (!name) continue;
    const image = typeof input.image_url === "string" && isHttpsUrl(input.image_url) && input.image_url.length <= 2000
      ? input.image_url
      : null;
    const key = nameKey(name);
    const seen = byKey.get(key);
    if (seen) {
      if (!seen.image_url && image) seen.image_url = image;
      continue;
    }
    if (byKey.size >= MAX_ARTISTS) continue;
    byKey.set(key, { name, image_url: image });
  }
  const taken = new Set<string>();
  return [...byKey.values()].map((a) => ({ id: artistId(a.name, taken), name: a.name, image_url: a.image_url }));
}

/** Existing line-up first (its ids stay the same), then new names it doesn't have yet. */
export function mergeArtists(existing: readonly Artist[], found: readonly { name: string; image_url?: string | null }[]): Artist[] {
  return buildArtists([...existing, ...found]);
}

/** festivals.artists from the database (or demo data): valid entries only, [] when null/invalid. */
export function parseArtists(raw: unknown): Artist[] {
  if (!Array.isArray(raw)) return [];
  const out: Artist[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    const r = ArtistSchema.safeParse(item);
    if (!r.success || ids.has(r.data.id)) continue;
    ids.add(r.data.id);
    out.push(r.data);
    if (out.length >= MAX_ARTISTS) break;
  }
  return out;
}

export function findArtist(list: readonly Artist[], id: string | null | undefined): Artist | null {
  if (!id) return null;
  return list.find((a) => a.id === id) ?? null;
}

/** Search match for the picker: case- and accent-insensitive "contains" ("satra" finds "ȘATRA B.E.N.Z."). */
export function foldForSearch(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLocaleLowerCase("en")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function filterArtists(list: readonly Artist[], query: string): Artist[] {
  const q = foldForSearch(query);
  if (!q) return [...list];
  const compact = q.replace(/ /g, "");
  return list.filter((a) => {
    const n = foldForSearch(a.name);
    return n.includes(q) || n.replace(/ /g, "").includes(compact);
  });
}

/** "42 artists" / "1 artist" / "No artists yet". */
export function artistCount(n: number): string {
  if (n === 0) return "No artists yet";
  return `${n} ${n === 1 ? "artist" : "artists"}`;
}
