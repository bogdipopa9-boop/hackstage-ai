// Organizer "Artists" editor (Listing tab, added 12 Dec): draft list, adding a name, saving and the
// "Find artists on the website" call.

import { buildArtists, cleanName, mergeArtists, MAX_ARTIST_NAME, MAX_ARTISTS, nameKey, type Artist } from "@/lib/artists";
import { api } from "./api";

export type AddResult = { list: Artist[]; error?: undefined } | { list?: undefined; error: string };

/** The list with one more name, or the reason it can't be added. */
export function addArtistName(list: readonly Artist[], raw: string): AddResult {
  const name = cleanName(raw);
  if (!name) return { error: "Type a name first." };
  if (name.length > MAX_ARTIST_NAME) return { error: `Keep it under ${MAX_ARTIST_NAME} characters.` };
  if (list.some((a) => nameKey(a.name) === nameKey(name))) return { error: "Already on the list." };
  if (list.length >= MAX_ARTISTS) return { error: `At most ${MAX_ARTISTS} artists.` };
  return { list: buildArtists([...list, { name }]) };
}

export function removeArtist(list: readonly Artist[], id: string): Artist[] {
  return buildArtists(list.filter((a) => a.id !== id));
}

/** True when the draft differs from what is saved (names, order and photos). */
export function isDirty(draft: readonly Artist[], saved: readonly Artist[]): boolean {
  if (draft.length !== saved.length) return true;
  return draft.some((a, i) => a.name !== saved[i].name || a.image_url !== saved[i].image_url);
}

/** PATCH body: names + photos; the server builds the ids. */
export function artistsPatch(list: readonly Artist[]) {
  return { artists: list.map((a) => ({ name: a.name, image_url: a.image_url })) };
}

/** POST /api/festivals/:id/artists/extract: the merged, saved line-up and how many were found. */
export async function findArtistsOnSite(festivalId: string): Promise<{ artists: Artist[]; found: number }> {
  return api<{ artists: Artist[]; found: number }>(`/api/festivals/${festivalId}/artists/extract`, { method: "POST" });
}

/** Draft after "Find artists": unsaved edits stay, found names are appended. */
export function withFound(draft: readonly Artist[], found: readonly Artist[]): Artist[] {
  return mergeArtists(draft, found);
}
