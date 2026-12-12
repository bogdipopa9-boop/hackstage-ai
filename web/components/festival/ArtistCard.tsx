"use client";

import { memo } from "react";
import type { Artist } from "@/lib/artists";

/**
 * One card of the artist picker. The outer element is the listbox option and the scroll-snap target
 * (never transformed); the inner `data-card` element is what ArtistCarousel scales, blurs and dims
 * as it scrolls, and `data-ring` is the accent outline of the centred card.
 */
export const ArtistCard = memo(function ArtistCard({
  artist,
  index,
  count,
  optionId,
  selected,
  onPick,
}: {
  artist: Artist;
  index: number;
  count: number;
  optionId: string;
  selected: boolean;
  onPick: (index: number) => void;
}) {
  return (
    <div
      id={optionId}
      role="option"
      aria-selected={selected}
      aria-label={artist.name}
      aria-posinset={index + 1}
      aria-setsize={count}
      onClick={() => onPick(index)}
      className="relative h-[calc(var(--card-w)*1.36)] w-[var(--card-w)] shrink-0 cursor-pointer snap-center select-none"
    >
      <div
        data-card=""
        className="relative h-full w-full overflow-hidden rounded-fest-v2 bg-[#141414]"
        style={{ transform: "scale(0.8)", filter: "blur(8px) brightness(0.35)" }}
      >
        {artist.image_url ? <PhotoFace artist={artist} /> : <NameFace artist={artist} />}
        <div
          data-ring=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-fest-v2 border-2 border-fest-primary"
          style={{ opacity: 0 }}
        />
      </div>
    </div>
  );
});

function PhotoFace({ artist }: { artist: Artist }) {
  return (
    <>
      <img
        src={artist.image_url ?? undefined}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 38%, rgba(0,0,0,0.55) 62%, rgba(0,0,0,0.92) 100%)" }}
      />
      <div className="absolute inset-x-4 bottom-4">
        <div className="fest-heading line-clamp-3 break-words text-[length:clamp(26px,calc(var(--card-w)*0.136),36px)] text-white">
          {artist.name}
        </div>
      </div>
    </>
  );
}

/** No photo: a dark card with the name large and an accent detail. */
function NameFace({ artist }: { artist: Artist }) {
  return (
    <div
      className="absolute inset-0 flex flex-col justify-between p-5"
      style={{
        background:
          "radial-gradient(120% 80% at 0% 0%, color-mix(in srgb, var(--c-primary) 22%, transparent) 0%, transparent 60%), #121212",
      }}
    >
      <span aria-hidden="true" className="block h-1.5 w-12 rounded-fest-pill bg-fest-primary" />
      <div className="fest-heading line-clamp-4 break-words text-[length:clamp(30px,calc(var(--card-w)*0.18),46px)] text-white">
        {artist.name}
      </div>
    </div>
  );
}
