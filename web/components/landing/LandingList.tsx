"use client";

import { useEffect, useMemo, useState } from "react";
import type { FestivalListItem } from "@/lib/data/festivals";
import { useDeviceSettings } from "@/lib/client/device-settings";
import { landingLayout, type LatLng } from "@/lib/client/landing";
import { EmptySearch } from "./EmptySearch";
import { LandingHeader } from "./LandingHeader";
import { StackedFestivals } from "./StackedFestivals";

/** `/` (spec 05 Landing): sticky header with the search inside it, festivals as a scroll-stacked deck (closest first). */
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
  const deck = useMemo(() => (layout.expanded ? [layout.expanded, ...layout.rest] : layout.rest), [layout]);
  const searching = query.trim().length > 0;

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-3.5 px-4 pb-10">
      <div className="sticky top-0 z-50 -mx-4 -mb-3.5 bg-black px-4 pb-3.5 pt-[var(--top)]">
        <LandingHeader query={query} onQueryChange={setQuery} />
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

      {deck.length > 0 ? (
        <StackedFestivals
          festivals={deck}
          closestId={layout.distanceKm !== null ? (layout.expanded?.id ?? null) : null}
          distanceKm={layout.distanceKm}
        />
      ) : null}
    </div>
  );
}
