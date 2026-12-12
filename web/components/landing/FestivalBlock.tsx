"use client";

import Link from "next/link";
import { NAV_OPEN } from "@/components/app/PageTransition";
import { formatDateRange, formatDistance } from "@/lib/client/landing";
import type { FestivalListItem } from "@/lib/data/festivals";

/**
 * Landing block (spec 05): cover fills the block and fades to black; name + city · dates bottom-right.
 * Expanded: 360 px, "Closest to you" tag, white arrow. Tap fades the festival in (press feedback comes from globals.css).
 */
export function FestivalBlock({
  festival,
  expanded = false,
  distanceKm = null,
  card = false,
}: {
  festival: FestivalListItem;
  expanded?: boolean;
  distanceKm?: number | null;
  /**
   * Home deck card (StackedFestivals): fills its slot (the deck sets the height), arrow always, festival logo top-right.
   * Type and logo scale with the deck's --grow (0 = short card waiting below the deck, 1 = full card on the deck).
   */
  card?: boolean;
}) {
  if (card) expanded = true;
  return (
    <Link
      href={`/f/${festival.slug}`}
      transitionTypes={[NAV_OPEN]}
      className="tile-press relative block overflow-hidden border border-[#2A2A2A] bg-[#111111] transition-[border-color] duration-200 hover:border-[#4A4A4A]"
      style={{
        height: card ? "100%" : expanded ? 360 : 180,
        borderRadius: card ? 28 : expanded ? 20 : 18,
      }}
    >
      {festival.cover_url ? (
        <img
          src={festival.cover_url}
          alt={`${festival.name} banner`}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: "50% 30%" }}
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : null}
      <div
        className="absolute inset-0"
        style={{
          // Card: the fade sits in the bottom 180 px only, so the strip that peeks out of the home deck shows the photo.
          background: card
            ? "linear-gradient(0deg, #000 0px, rgba(0,0,0,0.85) 70px, rgba(0,0,0,0) 190px)"
            : expanded
            ? "linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,0.85) 70%, #000 100%)"
            : "linear-gradient(180deg, rgba(0,0,0,0) 30%, rgba(0,0,0,0.85) 70%, #000 100%)",
        }}
      />
      {expanded && distanceKm !== null ? (
        <div className="absolute left-3.5 top-3.5 flex items-center gap-1.5 rounded-lg bg-black/70 px-2.5 py-1.5 text-xs font-semibold">
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
          Closest to you · {formatDistance(distanceKm)}
        </div>
      ) : null}
      {card && festival.brand_logo_url ? (
        <img
          src={festival.brand_logo_url}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute right-3.5 top-3.5 object-contain object-right-top"
          style={{
            height: "calc(64px + 40px * var(--grow, 1))",
            maxWidth: "calc(32% + 6% * var(--grow, 1))",
            filter: "drop-shadow(0 2px 10px rgba(0,0,0,0.55))",
          }}
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : null}
      <div
        className="absolute flex items-end justify-end gap-3"
        style={card ? { right: 18, bottom: 20, left: 18 } : expanded ? { right: 14, bottom: 16, left: 14 } : { right: 16, bottom: 14, left: 16 }}
      >
        <div className="min-w-0 text-right">
          <div className="truncate font-bold leading-[1.1]" style={{ fontSize: card ? "calc(20px + 10px * var(--grow, 1))" : expanded ? 24 : 18 }}>
            {festival.name}
          </div>
          <div className="mt-1 truncate text-[#B0B0B0]" style={{ fontSize: card ? "calc(13px + 2px * var(--grow, 1))" : expanded ? 14 : 13 }}>
            {festival.city} · {formatDateRange(festival.starts_on, festival.ends_on)}
          </div>
        </div>
        {expanded ? (
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </span>
        ) : null}
      </div>
    </Link>
  );
}
