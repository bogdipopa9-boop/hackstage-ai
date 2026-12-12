"use client";

import { useEffect, useRef } from "react";
import type { FestivalListItem } from "@/lib/data/festivals";
import { DECK_CARD_H, DeckCard } from "./DeckCard";

/** Bottom of the sticky home header (LandingList): --top + 40 px row + 14 px padding. */
const STACK_TOP = "calc(var(--top) + 54px)";
/** How much of each card stays visible above the one stacked on it. */
const PEEK = 12;
/** Space between cards that are not on the deck yet (gap-4). */
const GAP = 16;
/** Page padding under the deck (LandingList pb-10). */
const PAGE_PAD = 40;
/** Darkening per card on top. */
const DIM_STEP = 0.35;

/**
 * Home deck, like a deck of cards. Every card is sticky, one PEEK lower than the last: the first one sits
 * under the header and does not move, each next card scrolls up over it and stops with a PEEK of the card
 * under it showing. The browser does the stacking (CSS sticky), so it moves exactly with the finger; the
 * only script darkens covered cards, which can trail the scroll by a frame without anyone seeing it.
 */
export function StackedFestivals({
  festivals,
  closestId,
  distanceKm,
}: {
  festivals: FestivalListItem[];
  closestId: string | null;
  distanceKm: number | null;
}) {
  const slots = useRef<(HTMLDivElement | null)[]>([]);
  const shades = useRef<(HTMLDivElement | null)[]>([]);
  const n = festivals.length;

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const rects = slots.current.slice(0, n).map((el) => el?.getBoundingClientRect() ?? null);
      // How far each card has slid over the one before it (0..1).
      const cover = rects.map((r, i) => {
        const next = rects[i + 1];
        if (!r || !next || r.height <= PEEK) return 0;
        return Math.min(1, Math.max(0, (r.bottom - next.top) / (r.height - PEEK)));
      });
      let depth = 0;
      for (let i = n - 1; i >= 0; i--) {
        depth = cover[i] > 0 ? depth + cover[i] : 0;
        const shade = shades.current[i];
        if (shade) shade.style.opacity = String(Math.min(0.7, DIM_STEP * depth));
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [festivals, n]);

  return (
    // Inline-size container: the cards size their 16:9 banner from the deck width (cqw).
    <div className="flex flex-col" style={{ gap: GAP, containerType: "inline-size" }}>
      {festivals.map((f, i) => (
        <div
          key={f.id}
          ref={(el) => {
            slots.current[i] = el;
          }}
          className="sticky rounded-[24px]"
          style={{
            top: `calc(${STACK_TOP} + ${i * PEEK}px)`,
            zIndex: i + 1,
            boxShadow: i > 0 ? "0 -6px 18px rgba(0,0,0,0.55)" : undefined,
          }}
        >
          <DeckCard festival={f} distanceKm={f.id === closestId ? distanceKm : null} />
          <div
            ref={(el) => {
              shades.current[i] = el;
            }}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[24px] bg-black opacity-0"
          />
        </div>
      ))}
      {/* Room under the last card so it can reach its stop with the whole deck still on screen (lvh: also with the browser bars hidden). */}
      {n > 1 ? (
        <div
          aria-hidden="true"
          style={{
            height: `max(0px, calc(100lvh - ${STACK_TOP} - ${(n - 1) * PEEK}px - ${DECK_CARD_H} - ${GAP + PAGE_PAD}px))`,
          }}
        />
      ) : null}
    </div>
  );
}
