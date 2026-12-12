"use client";

import { useState } from "react";
import Link from "next/link";
import { NAV_OPEN } from "@/components/app/PageTransition";
import { formatDateRange, formatDistance } from "@/lib/client/landing";
import type { FestivalListItem } from "@/lib/data/festivals";

/** Height of the info row under the banner. */
export const DECK_ROW_H = 76;
/** Banner height: 16:9 of the card width (the deck is an inline-size container). */
export const DECK_BANNER_H = "56.25cqw";
/** Full card height, for the deck's spacing. */
export const DECK_CARD_H = `calc(${DECK_BANNER_H} + ${DECK_ROW_H}px)`;

/**
 * Home deck card (StackedFestivals): the festival banner whole at 16:9 (covers are wide, so nothing that
 * matters is cropped and nothing is drawn over it), then a row with the logo in a square badge, name,
 * city · dates and the arrow. "Closest to you" sits on the banner. Tap opens the festival.
 */
export function DeckCard({ festival, distanceKm = null }: { festival: FestivalListItem; distanceKm?: number | null }) {
  const [logoBroken, setLogoBroken] = useState(false);
  const logo = festival.brand_logo_url && !logoBroken ? festival.brand_logo_url : null;
  return (
    <Link
      href={`/f/${festival.slug}`}
      transitionTypes={[NAV_OPEN]}
      className="tile-press flex flex-col overflow-hidden rounded-[24px] border border-[#2A2A2A] bg-[#111111] transition-[border-color] duration-200 hover:border-[#4A4A4A]"
      style={{ height: DECK_CARD_H }}
    >
      <div className="relative w-full shrink-0 bg-[#1A1A1A]" style={{ height: DECK_BANNER_H }}>
        {festival.cover_url ? (
          <img
            src={festival.cover_url}
            alt={`${festival.name} banner`}
            className="absolute inset-0 h-full w-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        ) : null}
        {distanceKm !== null ? (
          <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-lg bg-black/70 px-2.5 py-1.5 text-xs font-semibold">
            <span className="h-1.5 w-1.5 rounded-full bg-white" />
            Closest to you · {formatDistance(distanceKm)}
          </div>
        ) : null}
      </div>
      <div className="flex min-h-0 flex-1 items-center gap-3 px-3.5">
        {logo ? (
          // Square marks fill a 48 px square; wide wordmarks widen the badge up to 104 px so they stay readable.
          <span className="flex h-12 min-w-12 max-w-[104px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#2A2A2A] bg-black p-1.5">
            <img
              src={logo}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="block h-full w-auto max-w-[90px] object-contain"
              onError={() => setLogoBroken(true)}
            />
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[19px] font-bold leading-[1.15]">{festival.name}</div>
          <div className="mt-0.5 truncate text-[13px] text-[#B0B0B0]">
            {festival.city} · {formatDateRange(festival.starts_on, festival.ends_on)}
          </div>
        </div>
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </span>
      </div>
    </Link>
  );
}
