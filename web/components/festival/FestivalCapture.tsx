"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Theme } from "@/lib/theme/schema";
import { festivalStyle } from "@/lib/theme/v2";
import { isMirrored, useCamera, type Recording } from "@/lib/client/camera";
import { useScreenGestures, useZoom } from "@/lib/client/capture-hooks";
import { useMediaStore } from "@/lib/client/media-store";
import { MediaInput } from "@/components/upload/MediaInput";
import { BackIcon, GLASS, RoundButton } from "./RoundButton";
import { CameraPreview } from "./CameraPreview";
import { CameraOff } from "./CameraOff";
import { FestivalFonts } from "./FestivalFonts";
import { FestivalLogo } from "./FestivalLogo";
import { HoldToFilm, RECORD_BOTTOM, RECORD_SIZE, type FilmingState } from "./HoldToFilm";
import { UploadClosed } from "./UploadClosed";
import { NAV_FORWARD } from "@/components/app/PageTransition";

export type CaptureFestival = {
  slug: string;
  name: string;
  ends_on?: string;
  logo_url?: string | null;
  cover_url?: string | null;
};

/** Black over the live camera, lifted while filming. The mockup's 75 % hid the preview in weak light (Razvan, 12 Dec). */
const CAMERA_TINT = 0.5;
const FLIP_SIZE = 52;
/** Flip button centre sits 112 px left of the record button centre (57 + 26 vs 149 + 46 in the mockup). */
const FLIP_OFFSET = 112;

/** Pointer released over the element it pressed (a touch slid off the button doesn't count). */
function releasedInside(e: ReactPointerEvent<HTMLElement>): boolean {
  const r = e.currentTarget.getBoundingClientRect();
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
}

/**
 * UI v2 "Before filming" (V2Capture): the live camera fills the screen under a black tint, fading to
 * solid black behind the bottom row; festival logo at the top, the accent + box (gallery, multiple)
 * in the middle, the flip-camera button left of the white hold-to-film button. Holding the button
 * lifts the tint and fades everything but the flip button out. A double tap anywhere flips the camera;
 * while a locked recording runs, a vertical drag anywhere zooms. Flip and zoom while filming need canvas
 * recording; the raw fallback hides flip and disables zoom. `preview` renders the same screen inert
 * (dashboard Theme tab) on black.
 */
export function FestivalCapture({
  festival,
  theme,
  preview = false,
  ended = false,
}: {
  festival: CaptureFestival;
  theme: Theme | null;
  preview?: boolean;
  /** Festival is over: show the upload-closed state instead. */
  ended?: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [filming, setFilming] = useState<FilmingState | null>(null);
  const { status: cameraStatus, facing, start: startCamera, flip, setVideo, source } = useCamera(!preview && !ended);
  const { zoom, getZoom, setZoom } = useZoom();
  const processing = useMediaStore((s) => s.processing);
  const reviewHref = `/f/${festival.slug}/review`;

  useEffect(() => {
    if (!preview) useMediaStore.getState().selectFestival(festival.slug);
  }, [preview, festival.slug]);

  const openPicker = () => {
    if (!preview) inputRef.current?.click();
  };

  const onFiles = async (files: File[]) => {
    await useMediaStore.getState().addFiles(files);
    router.push(reviewHref, { transitionTypes: [NAV_FORWARD] });
  };

  const onFilmingChange = useCallback(
    (state: FilmingState | null) => {
      setFilming(state);
      if (!state) setZoom(1);
    },
    [setZoom],
  );

  /** Flip is allowed before filming, and while filming only when recording through the canvas. */
  const canFlip = !preview && (!filming || filming.mode === "canvas");
  const flipCamera = useCallback(() => void flip(), [flip]);

  const cameraOff = cameraStatus === "denied" || cameraStatus === "unavailable";
  const gestures = !preview && !ended && !cameraOff && !processing;
  const { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } = useScreenGestures({
    enabled: gestures,
    onDoubleTap: canFlip ? flipCamera : undefined,
    zoomEnabled: !!filming?.locked && filming.mode === "canvas",
    getZoom,
    setZoom,
  });

  const onRecorded = useCallback(
    async (rec: Recording) => {
      await useMediaStore.getState().addRecorded(rec.file, rec.durationS);
      router.push(reviewHref, { transitionTypes: [NAV_FORWARD] });
    },
    [router, reviewHref],
  );

  if (ended && !preview) return <UploadClosed festival={festival} />;

  const live = !preview && cameraStatus === "ready";
  const fade = (hidden: boolean) => ({ opacity: hidden ? 0 : 1, pointerEvents: hidden ? "none" : "auto" }) as const;

  return (
    <div
      className={`relative h-full min-h-[inherit] w-full overflow-hidden bg-black text-white font-fest-body ${gestures ? "touch-none select-none" : ""}`}
      // touch-action none: no double-tap zoom, no scrolling while sliding to zoom.
      style={{ ...festivalStyle(theme), ...(gestures ? { WebkitTouchCallout: "none" } : null) }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <FestivalFonts theme={theme} />

      {!preview ? <CameraPreview setVideo={setVideo} live={live} mirrored={isMirrored(facing)} zoom={zoom} /> : null}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-black transition-opacity duration-300 ease-out"
        style={{ opacity: filming ? 0 : CAMERA_TINT }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[360px]"
        style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.7) 45%, #000 80%, #000 100%)" }}
      />

      <div className="absolute inset-0 transition-opacity duration-[250ms] ease-out" style={fade(!!filming)}>
        <div className="absolute left-4 top-[var(--top)]">
          {preview ? (
            <span className={`h-11 w-11 ${GLASS}`}>
              <BackIcon />
            </span>
          ) : (
            <RoundButton href="/" label="All festivals">
              <BackIcon />
            </RoundButton>
          )}
        </div>

        {/* pointer-events-none: this full-width box overlaps the back button and must not take its taps. */}
        <div className="pointer-events-none absolute inset-x-0 top-[calc(var(--top)_+_13px)] flex h-[191px] items-center justify-center px-6">
          <FestivalLogo theme={theme} name={festival.name} uploadedLogo={festival.logo_url} />
        </div>

        <button
          type="button"
          aria-label="Add photos or videos from your gallery"
          onClick={openPicker}
          className="absolute left-1/2 top-1/2 flex h-[55px] w-[72px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-fest-v2 bg-fest-primary"
        >
          <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="var(--c-on-primary)" strokeWidth="2.6" strokeLinecap="round">
            <path d="M12 4.5v15M4.5 12h15" />
          </svg>
        </button>
      </div>

      {!cameraOff || preview ? (
        <button
          type="button"
          aria-label="Flip camera"
          // Flips on pointer up: iOS sends no click for a second finger (the first one holding record).
          // Keyboard clicks (detail 0) still flip; pointer clicks were handled on pointer up.
          onPointerUp={(e) => canFlip && releasedInside(e) && flipCamera()}
          onClick={(e) => canFlip && e.detail === 0 && flipCamera()}
          className={`${GLASS} transition-opacity duration-[250ms] ease-out`}
          style={{
            position: "absolute",
            width: FLIP_SIZE,
            height: FLIP_SIZE,
            left: `calc(50% - ${FLIP_OFFSET + FLIP_SIZE / 2}px)`,
            bottom: `calc(${RECORD_BOTTOM + (RECORD_SIZE - FLIP_SIZE) / 2}px + env(safe-area-inset-bottom))`,
            ...fade(!!filming && !canFlip),
          }}
        >
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5" />
          </svg>
        </button>
      ) : null}

      {cameraOff && !preview ? (
        <CameraOff denied={cameraStatus === "denied"} onChoose={openPicker} />
      ) : (
        <HoldToFilm
          preview={preview}
          startCamera={startCamera}
          source={source}
          zoom={zoom}
          getZoom={getZoom}
          setZoom={setZoom}
          onFilmingChange={onFilmingChange}
          onRecorded={onRecorded}
        />
      )}

      {processing ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/70 text-sm font-semibold text-white">
          Getting your clips ready…
        </div>
      ) : null}

      {!preview ? <MediaInput inputRef={inputRef} onFiles={onFiles} /> : null}
    </div>
  );
}
