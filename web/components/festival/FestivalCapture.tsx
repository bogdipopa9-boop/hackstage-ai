"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Theme } from "@/lib/theme/schema";
import { festivalStyle } from "@/lib/theme/v2";
import { useCamera, type Recording } from "@/lib/client/camera";
import { useMediaStore } from "@/lib/client/media-store";
import { MediaInput } from "@/components/upload/MediaInput";
import { BackIcon, RoundButton } from "./RoundButton";
import { CameraOff } from "./CameraOff";
import { FestivalFonts } from "./FestivalFonts";
import { FestivalLogo } from "./FestivalLogo";
import { HoldToFilm } from "./HoldToFilm";
import { UploadClosed } from "./UploadClosed";

export type CaptureFestival = {
  slug: string;
  name: string;
  ends_on?: string;
  logo_url?: string | null;
  cover_url?: string | null;
};

/**
 * UI v2 "Before filming" (V2Capture): logo, accent + (native multi file input), white hold-to-film
 * button, round back button. `preview` renders the same screen inert (dashboard Theme tab).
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
  const [filming, setFilming] = useState(false);
  const { status: cameraStatus, start: startCamera, setVideo } = useCamera(!preview && !ended);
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
    router.push(reviewHref);
  };

  const onRecorded = useCallback(
    async (rec: Recording) => {
      await useMediaStore.getState().addRecorded(rec.file, rec.durationS);
      router.push(reviewHref);
    },
    [router, reviewHref],
  );

  if (ended && !preview) return <UploadClosed festival={festival} />;

  const cameraOff = cameraStatus === "denied" || cameraStatus === "unavailable";

  return (
    <div
      className="relative h-full min-h-[inherit] w-full overflow-hidden bg-[#141414] text-white font-fest-body"
      style={festivalStyle(theme)}
    >
      <FestivalFonts theme={theme} />

      {!preview ? (
        <video
          ref={setVideo}
          autoPlay
          muted
          playsInline
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
          style={{ opacity: cameraStatus === "ready" ? (filming ? 1 : 0.35) : 0 }}
        />
      ) : null}

      <div
        className="absolute inset-0 transition-opacity duration-[250ms] ease-out"
        style={{ opacity: filming ? 0 : 1, pointerEvents: filming ? "none" : "auto" }}
      >
        <div className="absolute left-4 top-[54px]">
          {preview ? (
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[rgba(9,18,23,0.6)]">
              <BackIcon />
            </span>
          ) : (
            <RoundButton href="/" label="All festivals">
              <BackIcon />
            </RoundButton>
          )}
        </div>

        <div className="absolute inset-x-0 top-[13%] flex justify-center px-10">
          <FestivalLogo theme={theme} name={festival.name} uploadedLogo={festival.logo_url} />
        </div>

        <button
          type="button"
          aria-label="Add photos or videos from your gallery"
          onClick={openPicker}
          className="absolute left-1/2 top-[45.7%] flex h-[72px] w-[72px] -translate-x-1/2 items-center justify-center rounded-fest-v2 bg-fest-primary"
        >
          <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="var(--c-on-primary)" strokeWidth="2.6" strokeLinecap="round">
            <path d="M12 4.5v15M4.5 12h15" />
          </svg>
        </button>
      </div>

      {cameraOff && !preview ? (
        <CameraOff denied={cameraStatus === "denied"} onChoose={openPicker} />
      ) : (
        <HoldToFilm preview={preview} startCamera={startCamera} onFilmingChange={setFilming} onRecorded={onRecorded} />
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
