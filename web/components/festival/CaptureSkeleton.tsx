"use client";

import { FLIP_OFFSET, FLIP_SIZE } from "./FestivalCapture";
import { RECORD_BOTTOM, RECORD_SIZE } from "./HoldToFilm";
import { BackIcon, GLASS, RoundButton } from "./RoundButton";

/**
 * What /f/[slug] shows while the festival loads (the layout's Suspense fallback, also what a prefetch
 * holds before the tap): the camera screen's frame without the festival, with the back button, flip
 * button and record button exactly where FestivalCapture puts them. The page slides in as a camera
 * screen at once and the logo, the + button and the live camera fill in, instead of a black page.
 * The back button works already.
 */
export function CaptureSkeleton() {
  return (
    <div className="relative h-dvh min-h-[560px] w-full overflow-hidden bg-black" aria-busy="true">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[360px]"
        style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.7) 45%, #000 80%, #000 100%)" }}
      />
      <div className="absolute left-4 top-[var(--top)]">
        <RoundButton href="/" label="All festivals">
          <BackIcon />
        </RoundButton>
      </div>
      <span
        aria-hidden="true"
        className={GLASS}
        style={{
          position: "absolute",
          width: FLIP_SIZE,
          height: FLIP_SIZE,
          left: `calc(50% - ${FLIP_OFFSET + FLIP_SIZE / 2}px)`,
          bottom: `calc(${RECORD_BOTTOM + (RECORD_SIZE - FLIP_SIZE) / 2}px + env(safe-area-inset-bottom))`,
        }}
      />
      <span
        aria-hidden="true"
        className="absolute left-1/2 -translate-x-1/2 rounded-full bg-white"
        style={{
          width: RECORD_SIZE,
          height: RECORD_SIZE,
          bottom: `calc(${RECORD_BOTTOM}px + env(safe-area-inset-bottom))`,
          boxShadow: "inset 0 0 0 5px #FFFFFF, inset 0 0 0 7px rgba(0,0,0,0.16)",
        }}
      />
    </div>
  );
}
