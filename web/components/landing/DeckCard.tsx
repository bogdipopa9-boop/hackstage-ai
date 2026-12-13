"use client";

import { useState } from "react";
import Link from "next/link";
import { NAV_OPEN } from "@/components/app/PageTransition";
import type { FestivalListItem } from "@/lib/data/festivals";

/** Card height: 16:9 of the card width (the deck is an inline-size container) plus 76 px, the height the info
 * row had; the banner now fills all of it. */
export const DECK_CARD_H = "calc(56.25cqw + 76px)";

/** Festivals whose logo is drawn on the banner. Others' covers already carry their name, so a logo would double it. */
const LOGO_ON_BANNER = new Set(["beach-please"]);

/**
 * Home deck card (StackedFestivals): the festival banner fills the whole card; for LOGO_ON_BANNER festivals
 * the logo is centred on it (a soft dark glow behind keeps it readable). "Closest to you" sits on the
 * banner of the nearest festival. Tap opens the festival.
 */
export function DeckCard({ festival, distanceKm = null }: { festival: FestivalListItem; distanceKm?: number | null }) {
  const [logoBroken, setLogoBroken] = useState(false);
  const logo =
    LOGO_ON_BANNER.has(festival.slug) && festival.brand_logo_url && !logoBroken ? festival.brand_logo_url : null;
  return (
    <Link
      href={`/f/${festival.slug}`}
      transitionTypes={[NAV_OPEN]}
      aria-label={festival.name}
      className="tile-press relative block overflow-hidden rounded-[24px] border border-[#2A2A2A] bg-[#111111] transition-[border-color] duration-200 hover:border-[#4A4A4A]"
      style={{ height: DECK_CARD_H }}
    >
      <div className="absolute inset-0 bg-[#1A1A1A]">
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
        {logo ? (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ background: "radial-gradient(ellipse 60% 65% at 50% 50%, rgba(0,0,0,0.55), rgba(0,0,0,0) 75%)" }}
            />
            {/* Square marks fill most of the banner height; wide wordmarks are capped by width instead. */}
            <img
              src={logo}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute left-1/2 top-1/2 block h-auto max-h-[62%] w-auto max-w-[66%] -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_4px_18px_rgba(0,0,0,0.6)]"
              onError={() => setLogoBroken(true)}
            />
          </>
        ) : null}
        {distanceKm !== null ? (
          <div className="absolute left-3 top-3 rounded-lg bg-black/70 px-2.5 py-1.5 text-xs font-semibold">Closest to you</div>
        ) : null}
      </div>
    </Link>
  );
}
