"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { applyCountLimit, issueLabel, useMediaStore } from "@/lib/client/media-store";
import { formatDuration } from "@/lib/client/format";
import { useFestival } from "./FestivalProvider";
import { CloseIcon, RoundButton } from "./RoundButton";

/**
 * UI v2 "After recording" (V2Review): the clip(s) playing inside the accent outline,
 * × discard, duration pill, scrubber, white → Next (straight to submit).
 */
export function ReviewScreen() {
  const router = useRouter();
  const { festival } = useFestival();
  const home = `/f/${festival.slug}`;
  const rawItems = useMediaStore((s) => s.items);
  const items = applyCountLimit(rawItems);
  const [index, setIndex] = useState(0);
  const [time, setTime] = useState(0);
  const [paused, setPaused] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    useMediaStore.getState().selectFestival(festival.slug);
  }, [festival.slug]);

  useEffect(() => {
    if (rawItems.length === 0) router.replace(home);
  }, [rawItems.length, router, home]);

  const current = items[Math.min(index, items.length - 1)];
  if (!current) return <div className="min-h-dvh bg-black" />;

  const duration = current.duration ?? 0;
  const go = (d: number) => {
    setTime(0);
    setPaused(false);
    setIndex((i) => (i + d + items.length) % items.length);
  };
  const discard = () => {
    useMediaStore.getState().remove(current.id);
    setTime(0);
    setIndex((i) => Math.max(0, Math.min(i, items.length - 2)));
  };
  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setPaused(false);
    } else {
      v.pause();
      setPaused(true);
    }
  };

  return (
    <div className="relative mx-auto h-dvh min-h-[600px] w-full max-w-[520px] overflow-hidden bg-black text-white">
      <div className="absolute bottom-6 left-3 right-3 top-[54px] overflow-hidden rounded-[22px] bg-black">
        {current.type === "video" ? (
          <video
            key={current.id}
            ref={videoRef}
            src={current.url}
            autoPlay
            loop
            muted
            playsInline
            className="h-full w-full object-cover"
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
          />
        ) : (
          <img key={current.id} src={current.url} alt="Your photo" className="h-full w-full object-cover" />
        )}
        {/* tap zones: previous / play-pause / next */}
        <div className="absolute inset-0 flex">
          <button type="button" aria-label="Previous clip" className="h-full w-1/4" onClick={() => items.length > 1 && go(-1)} />
          <button type="button" aria-label={paused ? "Play" : "Pause"} className="h-full flex-1" onClick={togglePlay} />
          <button type="button" aria-label="Next clip" className="h-full w-1/4" onClick={() => items.length > 1 && go(1)} />
        </div>
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[22.5px] left-[10.5px] right-[10.5px] top-[52.5px] rounded-[23.5px] border-[3px] border-fest-primary"
      />

      <div className="absolute left-7 top-[70px]">
        <RoundButton label="Discard this clip" onClick={discard}>
          <CloseIcon />
        </RoundButton>
      </div>

      {items.length > 1 ? (
        <div className="absolute left-1/2 top-[80px] -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-xs font-bold tabular-nums">
          {Math.min(index, items.length - 1) + 1} / {items.length}
        </div>
      ) : null}

      <div className="absolute right-7 top-[75px] flex flex-col items-end gap-2">
        <div className="flex h-[34px] items-center gap-2 rounded-fest-pill bg-fest-primary px-3.5 text-[13px] font-bold tracking-[0.05em] text-fest-on-primary">
          {current.type === "video" ? (
            <>
              <span
                aria-hidden="true"
                className="h-0 w-0 border-y-[5px] border-l-8 border-y-transparent"
                style={{ borderLeftColor: "var(--c-on-primary)" }}
              />
              {formatDuration(duration)}
            </>
          ) : (
            "PHOTO"
          )}
        </div>
        {current.issue ? (
          <div className="rounded-lg bg-[#261512] px-2.5 py-1 text-xs font-extrabold uppercase text-[#FF6F66]">
            {issueLabel(current.issue)}
          </div>
        ) : null}
      </div>

      {current.type === "video" && duration > 0 ? (
        <div className="absolute bottom-11 left-7 right-[110px] h-4">
          <div className="absolute top-1.5 h-1 w-full rounded-sm bg-white/30">
            <div className="h-1 rounded-sm bg-white" style={{ width: `${Math.min(100, (time / duration) * 100)}%` }} />
          </div>
          <input
            type="range"
            aria-label="Scrub"
            min={0}
            max={duration}
            step={0.05}
            value={Math.min(time, duration)}
            onChange={(e) => {
              const t = Number(e.currentTarget.value);
              if (videoRef.current) videoRef.current.currentTime = t;
              setTime(t);
            }}
            className="absolute inset-0 h-4 w-full cursor-pointer opacity-0"
          />
        </div>
      ) : null}

      <Link
        href={`${home}/submit`}
        aria-label="Next"
        className="absolute bottom-2.5 right-2.5 flex h-[74px] w-[77px] items-center justify-center rounded-fest-round bg-white"
        style={{ boxShadow: "0 0 0 8px #000" }}
      >
        <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </Link>
    </div>
  );
}
