"use client";

import Link from "next/link";
import { useState } from "react";
import { formatDateRange, formatDistance } from "@/lib/client/landing";
import type { FestivalListItem } from "@/lib/data/festivals";

/**
 * Landing block (spec 05): cover fills the block and fades to black; name + city · dates bottom-right.
 * Expanded: 360 px, "Closest to you" tag, white arrow. Tap gets a white edge, then the festival fades in.
 */
export function FestivalBlock({
  festival,
  expanded = false,
  distanceKm = null,
}: {
  festival: FestivalListItem;
  expanded?: boolean;
  distanceKm?: number | null;
}) {
  const [tapped, setTapped] = useState(false);
  return (
    <Link
      href={`/f/${festival.slug}`}
      onClick={() => setTapped(true)}
      className="relative block overflow-hidden border border-[#2A2A2A] bg-[#111111] transition-[border-color,box-shadow] duration-200 hover:border-[#4A4A4A]"
      style={{
        height: expanded ? 360 : 180,
        borderRadius: expanded ? 20 : 18,
        boxShadow: tapped ? "0 0 0 2px #FFFFFF" : undefined,
      }}
    >
      {festival.cover_url ? (
        <img
          src={festival.cover_url}
          alt={`${festival.name} banner`}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: "50% 30%" }}
        />
      ) : null}
      <div
        className="absolute inset-0"
        style={{
          background: expanded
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
      <div
        className="absolute flex items-end justify-end gap-3"
        style={expanded ? { right: 14, bottom: 16, left: 14 } : { right: 16, bottom: 14, left: 16 }}
      >
        <div className="min-w-0 text-right">
          <div className="truncate font-bold leading-[1.1]" style={{ fontSize: expanded ? 24 : 18 }}>
            {festival.name}
          </div>
          <div className="mt-1 truncate text-[#B0B0B0]" style={{ fontSize: expanded ? 14 : 13 }}>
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
