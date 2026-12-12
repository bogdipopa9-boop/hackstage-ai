"use client";

import { useEffect, useMemo, useState } from "react";
import type { FestivalListItem } from "@/lib/data/festivals";
import { useDeviceSettings } from "@/lib/client/device-settings";
import { landingLayout, nearbyCity, type LatLng } from "@/lib/client/landing";
import { EmptySearch } from "./EmptySearch";
import { FestivalBlock } from "./FestivalBlock";
import { LandingHeader } from "./LandingHeader";
import { SearchBar } from "./SearchBar";

/** `/` (spec 05 Landing): sticky header + search, closest festival expanded, compact blocks below. */
export function LandingList({
  festivals,
  notice,
  banner,
}: {
  festivals: FestivalListItem[];
  notice?: string;
  /** One line above the list (demo mode). */
  banner?: string;
}) {
  const [query, setQuery] = useState("");
  const [located, setPosition] = useState<LatLng | null>(null);
  // Settings > Location "Off": never ask the browser, and forget a position found earlier on this page.
  const locationOn = useDeviceSettings().location !== "off";
  const position = locationOn ? located : null;

  useEffect(() => {
    if (!locationOn || !festivals.length || typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => setPosition({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setPosition(null),
      { maximumAge: 10 * 60 * 1000, timeout: 10_000 },
    );
  }, [festivals.length, locationOn]);

  const layout = useMemo(() => landingLayout(festivals, { query, position }), [festivals, query, position]);
  const city = useMemo(() => nearbyCity(festivals, position), [festivals, position]);
  const searching = query.trim().length > 0;

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-3.5 px-4 pb-10">
      <div className="sticky top-0 z-10 flex flex-col gap-4 bg-black pb-1.5 pt-[var(--top)]">
        <LandingHeader city={city} />
        <SearchBar value={query} onChange={setQuery} />
      </div>

      {banner ? (
        <p className="rounded-xl border border-[#1F1F1F] px-3.5 py-2.5 text-[13px] leading-snug text-[#8A8A8A]">{banner}</p>
      ) : null}

      {notice ? <p className="mt-10 px-2 text-center text-[15px] text-[#8A8A8A]">{notice}</p> : null}

      {!notice && festivals.length === 0 ? (
        <p className="mt-10 px-2 text-center text-[15px] text-[#8A8A8A]">No festivals are open for clips right now.</p>
      ) : null}

      {searching && layout.rest.length === 0 && festivals.length > 0 ? (
        <EmptySearch query={query} onClear={() => setQuery("")} />
      ) : null}

      {layout.expanded ? (
        <FestivalBlock festival={layout.expanded} expanded distanceKm={layout.distanceKm} />
      ) : null}

      {layout.rest.length > 0 && !searching ? (
        <div className="px-2 pt-3 text-xs font-semibold tracking-[0.12em] text-[#8A8A8A]">ALL FESTIVALS</div>
      ) : null}

      {layout.rest.map((f) => (
        <FestivalBlock key={f.id} festival={f} />
      ))}
    </div>
  );
}
