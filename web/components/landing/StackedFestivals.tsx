"use client";

import { useEffect, useRef } from "react";
import type { FestivalListItem } from "@/lib/data/festivals";
import { FestivalBlock } from "./FestivalBlock";

/** Height of the sticky home header (LandingList): --top + 40 px row + 14 px gap. */
const STACK_TOP = "calc(var(--top) + 56px)";
/** How much of each card stays visible above the one stacked on it. */
const PEEK = 12;
/** Shrink and darkening per card stacked on top (scroll-linked). */
const SCALE_STEP = 0.05;
const DIM_STEP = 0.32;

/**
 * Home deck: every festival card is sticky, one PEEK lower than the last, so scrolling slides the next
 * card up from the bottom until it stops just under the previous one. Covered cards shrink a little and
 * darken in step with the scroll; scrolling back unstacks them the same way.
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
  const faces = useRef<(HTMLDivElement | null)[]>([]);
  const shades = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const update = () => {
      frame = 0;
      const rects = slots.current.map((el) => el?.getBoundingClientRect() ?? null);
      // overlap[i]: how far card i+1 has slid over card i (0..1 of the card height, minus the peek).
      const overlap = rects.map((r, i) => {
        const next = rects[i + 1];
        if (!r || !next) return 0;
        const travel = r.height - PEEK;
        return Math.min(1, Math.max(0, (r.bottom - next.top) / travel));
      });
      let depth = 0;
      for (let i = rects.length - 1; i >= 0; i--) {
        depth = overlap[i] > 0 ? depth + overlap[i] : 0;
        const face = faces.current[i];
        const shade = shades.current[i];
        if (face) face.style.transform = reduce ? "" : `scale(${1 - SCALE_STEP * depth})`;
        if (shade) shade.style.opacity = String(Math.min(0.75, DIM_STEP * depth));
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
  }, [festivals]);

  const n = festivals.length;
  return (
    <div
      className="relative flex flex-col gap-4"
      style={{ ["--card-h" as string]: "min(64svh, 520px)" }}
    >
      {festivals.map((f, i) => (
        <div
          key={f.id}
          ref={(el) => {
            slots.current[i] = el;
          }}
          className="sticky"
          style={{ top: `calc(${STACK_TOP} + ${i * PEEK}px)`, zIndex: i + 1 }}
        >
          <div
            ref={(el) => {
              faces.current[i] = el;
            }}
            className="relative origin-top will-change-transform"
          >
            <FestivalBlock festival={f} card distanceKm={f.id === closestId ? distanceKm : null} />
            <div
              ref={(el) => {
                shades.current[i] = el;
              }}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[28px] bg-black opacity-0"
            />
          </div>
        </div>
      ))}
      {/* Room under the last card so it can reach its stop and the deck stays on screen. */}
      <div
        aria-hidden="true"
        style={{ height: `max(24px, calc(100svh - ${STACK_TOP} - ${(n - 1) * PEEK}px - var(--card-h) - 16px))` }}
      />
    </div>
  );
}
