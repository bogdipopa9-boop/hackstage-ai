"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { filterArtists, findArtist, type Artist } from "@/lib/artists";
import { useMediaStore } from "@/lib/client/media-store";
import { useFestival } from "./FestivalProvider";
import { ArtistCarousel } from "./ArtistCarousel";
import { ArtistSearch } from "./ArtistSearch";
import { BackIcon, RoundButton } from "./RoundButton";
import { NAV_FORWARD, NAV_NONE } from "@/components/app/PageTransition";

/** Show the search field from this many artists on (a short line-up is quicker to swipe). */
const SEARCH_FROM = 9;

/**
 * /f/[slug]/artist (added 12 Dec): "Who did you film?" between review and submit. A swipeable card
 * carousel of the festival's line-up; "That's who I filmed" tags every selected clip with the centred
 * artist, "Not sure" clears it. No clips → back to the festival page; no line-up → straight to submit.
 */
export function ArtistScreen() {
  const router = useRouter();
  const { festival } = useFestival();
  const home = `/f/${festival.slug}`;
  const artists = festival.artists;
  const clipCount = useMediaStore((s) => s.items.length);
  const [query, setQuery] = useState("");
  const [centerId, setCenterId] = useState<string | null>(
    () => findArtist(artists, useMediaStore.getState().artistId)?.id ?? artists[0]?.id ?? null,
  );

  useEffect(() => {
    useMediaStore.getState().selectFestival(festival.slug);
  }, [festival.slug]);

  const skip = clipCount === 0 || artists.length === 0;
  useEffect(() => {
    if (clipCount === 0) router.replace(home, { transitionTypes: [NAV_NONE] });
    else if (artists.length === 0) router.replace(`${home}/submit`, { transitionTypes: [NAV_NONE] });
  }, [clipCount, artists.length, router, home]);

  const shown = useMemo(() => filterArtists(artists, query), [artists, query]);
  const found = shown.findIndex((a) => a.id === centerId);
  const index = Math.max(0, found);
  const selected: Artist | null = shown[index] ?? null;

  const onIndex = useCallback((i: number) => setCenterId(shown[i]?.id ?? null), [shown]);

  const search = (q: string) => {
    setQuery(q);
    const next = filterArtists(artists, q);
    if (!next.some((a) => a.id === centerId)) setCenterId(next[0]?.id ?? null);
  };

  const choose = (artistId: string | null) => {
    useMediaStore.getState().setArtist(artistId);
    router.push(`${home}/submit`, { transitionTypes: [NAV_FORWARD] });
  };

  if (skip) return <div className="min-h-dvh bg-black" />;

  return (
    <div className="relative mx-auto flex h-dvh min-h-[560px] w-full max-w-[520px] flex-col overflow-hidden bg-black text-white">
      <div className="relative flex h-11 shrink-0 items-center justify-center px-5" style={{ marginTop: "var(--top)" }}>
        <RoundButton href={`${home}/review`} label="Back to your clips" className="absolute left-5 top-0">
          <BackIcon />
        </RoundButton>
        <h1 className="fest-heading m-0 px-14 text-center text-[length:clamp(22px,6.4vw,28px)] leading-none">Who did you film?</h1>
      </div>

      {artists.length >= SEARCH_FROM ? (
        <div className="mt-4 shrink-0 px-5">
          <ArtistSearch value={query} onChange={search} />
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
        {shown.length ? (
          <>
            <ArtistCarousel artists={shown} index={index} onIndex={onIndex} label="Artists" />
            <div aria-hidden="true" className="mt-1 text-[13px] tabular-nums text-white/55">
              {index + 1} / {shown.length}
            </div>
            <p className="sr-only" aria-live="polite">
              {selected ? `${selected.name}, ${index + 1} of ${shown.length}` : ""}
            </p>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 px-8 text-center">
            <div className="text-[15px] text-white/75">No artist matches “{query.trim()}”.</div>
            <button type="button" onClick={() => search("")} className="p-2 text-[15px] font-semibold text-fest-primary">
              Clear search
            </button>
          </div>
        )}
      </div>

      <div
        className="flex shrink-0 flex-col gap-1 px-5 pt-3"
        style={{ paddingBottom: "calc(16px + env(safe-area-inset-bottom))" }}
      >
        <button
          type="button"
          onClick={() => selected && choose(selected.id)}
          disabled={!selected}
          aria-label={selected ? `That's who I filmed: ${selected.name}` : "That's who I filmed"}
          className="h-[52px] rounded-fest-pill bg-fest-primary text-sm font-extrabold uppercase tracking-[0.05em] text-fest-on-primary focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white disabled:opacity-40"
        >
          That&apos;s who I filmed
        </button>
        <button
          type="button"
          onClick={() => choose(null)}
          className="h-11 text-[15px] font-semibold text-white/75 focus-visible:outline-2 focus-visible:outline-white"
        >
          Not sure
        </button>
      </div>
    </div>
  );
}
