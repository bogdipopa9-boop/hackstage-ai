"use client";

import { useEffect, useRef } from "react";
import type { FestivalListItem } from "@/lib/data/festivals";
import { FestivalBlock } from "./FestivalBlock";

/** Bottom of the sticky home header (LandingList): --top + 40 px row + 14 px padding. */
const STACK_TOP = "calc(var(--top) + 54px)";
/** Full card height on the deck. */
const CARD_H = "min(64svh, 520px)";
/** How much of each card stays visible above the one stacked on it. */
const PEEK = 12;
/** Space between waiting cards. */
const GAP = 16;
/** Shrink and darkening per card stacked on top (scroll-linked). */
const SCALE_STEP = 0.05;
const DIM_STEP = 0.32;
/** Covered cards stop shrinking after this many cards on top of them. */
const MAX_DEPTH = 4;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * Home deck, like a deck of cards: every card is full size. The first one sits under the header and does
 * not move; the others wait below it and scrolling slides the next one up onto the deck until only a PEEK of
 * the card under it shows. Covered cards shrink a little and darken. Scrolling back takes the cards off the
 * deck the same way.
 *
 * The page scrolls normally: the deck is a sticky stage inside a box that is one card's travel taller per
 * card, and every card's place comes from how far that box has scrolled. The first paint (server, no JS yet)
 * is the not-scrolled layout in CSS.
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
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const sizer = useRef<HTMLDivElement>(null);
  const slots = useRef<(HTMLDivElement | null)[]>([]);
  const faces = useRef<(HTMLDivElement | null)[]>([]);
  const shades = useRef<(HTMLDivElement | null)[]>([]);
  const n = festivals.length;

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const update = () => {
      frame = 0;
      if (!box.current || !stage.current || !sizer.current) return;
      const cardH = sizer.current.offsetHeight;
      // Scroll distance that brings one card from its place below the deck onto the deck.
      const travel = cardH + GAP - PEEK;
      const scrolled = Math.max(0, stage.current.getBoundingClientRect().top - box.current.getBoundingClientRect().top);

      // t[i]: how far card i has come onto the deck (the first card is there from the start).
      const t = Array.from({ length: n }, (_, i) => (i === 0 ? 1 : clamp01((scrolled - (i - 1) * travel) / travel)));
      let prevY = 0;
      for (let i = 0; i < n; i++) {
        let y: number;
        if (i === 0) y = 0;
        // On its way: from just below the deck (PEEK * (i - 1) + cardH + GAP) up to its stop (PEEK * i).
        else if (t[i] > 0) y = PEEK * (i - 1) + cardH + GAP - t[i] * travel;
        // Waiting: queued under the card before it.
        else y = prevY + cardH + GAP;
        prevY = y;
        const slot = slots.current[i];
        if (slot) slot.style.transform = `translate3d(0, ${y}px, 0)`;
      }
      // depth: how many cards (fractions while one slides in) lie on top of card i.
      let depth = 0;
      for (let i = n - 1; i >= 0; i--) {
        const d = Math.min(MAX_DEPTH, depth);
        const face = faces.current[i];
        const shade = shades.current[i];
        if (face) face.style.transform = reduce || d === 0 ? "" : `scale(${1 - SCALE_STEP * d})`;
        if (shade) shade.style.opacity = String(Math.min(0.75, DIM_STEP * d));
        depth += i > 0 ? t[i] : 0;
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

  // The page keeps 40 px of padding under the deck (LandingList pb-10): the stage leaves room for it, so it is
  // still pinned under the header at the very bottom of the page.
  const stageH = `calc(100svh - ${STACK_TOP} - 40px)`;
  return (
    <div
      ref={box}
      className="relative"
      // One card's travel of extra scroll per card after the first.
      style={{ height: n > 1 ? `calc(${stageH} + ${n - 1} * (${CARD_H} + ${GAP - PEEK}px))` : CARD_H }}
    >
      <div
        ref={stage}
        className="sticky"
        style={{ top: STACK_TOP, height: n > 1 ? stageH : CARD_H, overflow: "clip", overflowClipMargin: 4 }}
      >
        <div ref={sizer} aria-hidden="true" className="pointer-events-none invisible absolute w-0" style={{ height: CARD_H }} />
        {festivals.map((f, i) => (
          <div
            key={f.id}
            ref={(el) => {
              slots.current[i] = el;
            }}
            className="absolute inset-x-0 top-0 will-change-transform"
            // Not scrolled yet: the cards one under the other.
            style={{
              zIndex: i + 1,
              height: CARD_H,
              transform: i === 0 ? undefined : `translateY(calc(${i} * (${CARD_H} + ${GAP}px)))`,
            }}
          >
            <div
              ref={(el) => {
                faces.current[i] = el;
              }}
              className="relative h-full origin-top will-change-transform"
            >
              <FestivalBlock festival={f} card distanceKm={f.id === closestId ? distanceKm : null} />
              <div
                ref={(el) => {
                  shades.current[i] = el;
                }}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-black opacity-0"
                style={{ borderRadius: 28 }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
