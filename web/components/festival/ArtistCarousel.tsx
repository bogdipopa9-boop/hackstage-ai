"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";
import type { Artist } from "@/lib/artists";
import {
  CARD_GAP,
  CARD_WIDTH_CSS,
  cardLook,
  cardOffset,
  centeredIndex,
  keyTarget,
  lookFilter,
  lookTransform,
} from "@/lib/client/artist-carousel";
import { ArtistCard } from "./ArtistCard";

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * Horizontal, swipeable, snap-to-centre carousel of artist cards (a labelled listbox). The centred
 * card is large and sharp; neighbours peek in smaller, blurred and dimmed, and sharpen continuously
 * as they slide in. One rAF-throttled scroll handler writes the card styles directly (no React state
 * per frame); React only hears when the centred card changes. Tap a side card or use the arrow keys
 * to centre it.
 */
export function ArtistCarousel({
  artists,
  index,
  onIndex,
  label,
}: {
  artists: readonly Artist[];
  /** The centred card (controlled loosely: the carousel jumps to it when the list changes). */
  index: number;
  onIndex: (index: number) => void;
  label: string;
}) {
  const uid = useId();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stepRef = useRef(0);
  const widthRef = useRef(0);
  const lastIndex = useRef(-1);
  const targetRef = useRef<number | null>(null);
  /** Last offset written per card (×500, rounded), so unchanged cards are skipped. */
  const applied = useRef<number[]>([]);
  const frame = useRef(0);
  const shownList = useRef<readonly Artist[] | null>(null);
  const onIndexRef = useRef(onIndex);

  useEffect(() => {
    onIndexRef.current = onIndex;
  });

  const measure = useCallback((): boolean => {
    const s = scrollerRef.current;
    const first = s?.children[0] as HTMLElement | undefined;
    if (!s || !first) return false;
    widthRef.current = first.offsetWidth;
    stepRef.current = first.offsetWidth + CARD_GAP;
    applied.current = [];
    return stepRef.current > CARD_GAP;
  }, []);

  const paint = useCallback(() => {
    frame.current = 0;
    const s = scrollerRef.current;
    const step = stepRef.current;
    if (!s || !step) return;
    const left = s.scrollLeft;
    const kids = s.children;
    for (let i = 0; i < kids.length; i++) {
      const p = Math.max(-2, Math.min(2, cardOffset(i, left, step)));
      const key = Math.round(p * 500);
      if (applied.current[i] === key) continue;
      applied.current[i] = key;
      const card = kids[i].firstElementChild as HTMLElement | null;
      if (!card) continue;
      const look = cardLook(p, widthRef.current);
      card.style.transform = lookTransform(look);
      card.style.filter = lookFilter(look);
      card.style.opacity = String(look.opacity);
      card.style.willChange = Math.abs(p) < 1.6 ? "transform, filter" : "auto";
      const ring = card.lastElementChild as HTMLElement | null;
      if (ring?.hasAttribute("data-ring")) ring.style.opacity = String(look.ring);
    }
    const i = centeredIndex(left, step, kids.length);
    if (targetRef.current === i) targetRef.current = null;
    if (i !== lastIndex.current) {
      lastIndex.current = i;
      onIndexRef.current(i);
    }
  }, []);

  // On mount and whenever the list changes (search): jump straight to the chosen card.
  useLayoutEffect(() => {
    const s = scrollerRef.current;
    if (!s || shownList.current === artists) return;
    shownList.current = artists;
    targetRef.current = null;
    if (!measure()) return;
    lastIndex.current = index;
    s.scrollLeft = index * stepRef.current;
    paint();
  }, [artists, index, measure, paint]);

  // One passive scroll listener, painted at most once per frame; re-measure on resize.
  useEffect(() => {
    const s = scrollerRef.current;
    if (!s) return;
    const onScroll = () => {
      if (!frame.current) frame.current = requestAnimationFrame(paint);
    };
    s.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(() => {
      if (!measure()) return;
      s.scrollLeft = Math.max(0, lastIndex.current) * stepRef.current;
      paint();
    });
    ro.observe(s);
    return () => {
      s.removeEventListener("scroll", onScroll);
      ro.disconnect();
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [measure, paint]);

  const scrollToIndex = useCallback((i: number) => {
    const s = scrollerRef.current;
    if (!s || !stepRef.current) return;
    targetRef.current = i;
    s.scrollTo({ left: i * stepRef.current, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, []);

  const onPick = useCallback(
    (i: number) => {
      if (i !== lastIndex.current) scrollToIndex(i);
    },
    [scrollToIndex],
  );

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const from = targetRef.current ?? lastIndex.current;
    const to = keyTarget(e.key, Math.max(0, from), artists.length);
    if (to === null) return;
    e.preventDefault();
    if (to !== from) scrollToIndex(to);
  };

  return (
    <div className="w-full" style={{ "--card-w": CARD_WIDTH_CSS } as CSSProperties}>
      <div
        ref={scrollerRef}
        role="listbox"
        aria-label={label}
        aria-orientation="horizontal"
        aria-activedescendant={artists.length ? `${uid}-opt-${index}` : undefined}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className="flex w-full snap-x snap-mandatory gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain py-3 outline-none [scrollbar-width:none] before:block before:w-[calc(50%-var(--card-w)/2-12px)] before:shrink-0 before:content-[''] after:block after:w-[calc(50%-var(--card-w)/2-12px)] after:shrink-0 after:content-[''] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/60 [&::-webkit-scrollbar]:hidden"
      >
        {artists.map((a, i) => (
          <ArtistCard
            key={a.id}
            artist={a}
            index={i}
            count={artists.length}
            optionId={`${uid}-opt-${i}`}
            selected={i === index}
            onPick={onPick}
          />
        ))}
      </div>
    </div>
  );
}
