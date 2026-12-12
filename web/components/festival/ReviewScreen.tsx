"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { applyCountLimit, issueLabel, itemTrim, useMediaStore, type MediaItem } from "@/lib/client/media-store";
import { extractThumbnails, THUMB_COUNT } from "@/lib/client/thumbnails";
import { END_SLACK, pillText } from "@/lib/client/trim-strip";
import { isSquareTheme } from "@/lib/theme/v2";
import { NAV_BACK, NAV_FORWARD } from "@/components/app/PageTransition";
import { useFestival } from "./FestivalProvider";
import { CloseIcon, GLASS } from "./RoundButton";
import { TrimStrip, type DragKind, type SeekMode } from "./TrimStrip";

/** Pointer travel (px) that counts as a swipe between clips. */
const SWIPE_PX = 50;
const CLIP_TINT = 0.2;

/** A seek that hasn't finished after this long (ms) no longer holds back the next one. */
const SEEK_WAIT_MS = 250;
/** readyState from which currentTime can be set (HTMLMediaElement.HAVE_METADATA). */
const HAVE_METADATA = 1;

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * UI v2 "After recording" (V2Review): the clip plays full screen under a light tint; top row ✕ discard,
 * accent pill with the kept length, white → Next; bottom row play/pause and the trim strip (filmstrip,
 * handles, playhead). Playback loops inside the kept part. Several clips: swipe or the dots, each with
 * its own trim (kept in the media store and sent as metadata, never cut in the browser).
 */
export function ReviewScreen() {
  const router = useRouter();
  const { festival, theme } = useFestival();
  const home = `/f/${festival.slug}`;
  const rawItems = useMediaStore((s) => s.items);
  const items = applyCountLimit(rawItems);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    useMediaStore.getState().selectFestival(festival.slug);
  }, [festival.slug]);

  useEffect(() => {
    if (rawItems.length === 0) router.replace(home, { transitionTypes: [NAV_BACK] });
  }, [rawItems.length, router, home]);

  const at = Math.min(index, items.length - 1);
  const current = items[at];
  if (!current) return <div className="min-h-dvh bg-black" />;

  const go = (i: number) => setIndex(((i % items.length) + items.length) % items.length);
  const discard = () => {
    useMediaStore.getState().remove(current.id);
    setIndex((i) => Math.max(0, Math.min(i, items.length - 2)));
  };

  return (
    <div className="relative mx-auto h-dvh min-h-[600px] w-full max-w-[520px] overflow-hidden bg-black text-white">
      <ClipView
        key={current.id}
        item={current}
        square={isSquareTheme(theme)}
        onSwipe={(dir) => items.length > 1 && go(at + dir)}
      />

      <button type="button" aria-label="Discard this clip" onClick={discard} className={`absolute left-5 top-[var(--top)] h-12 w-12 ${GLASS}`}>
        <CloseIcon />
      </button>

      <Link
        href={festival.artists.length ? `${home}/artist` : `${home}/submit`}
        aria-label="Next"
        transitionTypes={[NAV_FORWARD]}
        className="press-round press-dark absolute right-5 top-[var(--top)] flex h-12 w-12 items-center justify-center rounded-full bg-white focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
      >
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </Link>

      {items.length > 1 ? (
        <div
          className="absolute inset-x-0 flex justify-center gap-1.5"
          style={{ bottom: `calc(${current.type === "video" ? 110 : 48}px + env(safe-area-inset-bottom))` }}
        >
          {items.map((it, i) => (
            <button
              key={it.id}
              type="button"
              aria-label={`Clip ${i + 1} of ${items.length}`}
              aria-current={i === at ? "true" : undefined}
              onClick={() => go(i)}
              className="flex h-6 w-4 items-center justify-center"
            >
              <span className={`block h-1.5 w-1.5 rounded-full ${i === at ? "bg-fest-primary" : "bg-white/40"}`} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * play() that falls back to muted when the browser blocks sound (iOS / Chrome without a user gesture).
 * AbortError only means a pause() or a new source interrupted it: nothing to fix. `wanted` says whether
 * playback is still wanted when the promise settles; `blocked` runs when even muted play fails.
 */
function playWithFallback(v: HTMLVideoElement, wanted: () => boolean, blocked: () => void) {
  v.play().catch((err: unknown) => {
    const name = err instanceof DOMException ? err.name : "";
    if (name === "AbortError" || !wanted()) return;
    if (name === "NotAllowedError" && !v.muted) {
      v.muted = true;
      v.play().catch((e2: unknown) => {
        if (wanted() && !(e2 instanceof DOMException && e2.name === "AbortError")) blocked();
      });
    } else {
      blocked();
    }
  });
}

/** Seeks waiting for the next animation frame: only the latest wanted position is kept. */
type SeekQueue = { pending: { t: number; fast: boolean } | null; frame: number; lastAt: number };

/**
 * "fast" (a moving finger): coalesced to at most one seek per animation frame, the last one asked for
 * wins, fastSeek where it exists. "exact": applied now, frame-accurate. Before the metadata is loaded
 * the seek stays pending and onLoadedMetadata applies it.
 */
function queueSeek(q: SeekQueue, video: () => HTMLVideoElement | null, t: number, mode: SeekMode) {
  q.pending = { t, fast: mode === "fast" };
  if (mode === "exact") {
    cancelAnimationFrame(q.frame);
    flushSeek(q, video);
  } else if (!q.frame) {
    q.frame = requestAnimationFrame(() => flushSeek(q, video));
  }
}

function flushSeek(q: SeekQueue, video: () => HTMLVideoElement | null) {
  q.frame = 0;
  const v = video();
  const p = q.pending;
  if (!v || !p || v.readyState < HAVE_METADATA) return;
  // iOS: a seek that is still decoding gets thrown away by the next one; let it land (briefly) first.
  if (p.fast && v.seeking && performance.now() - q.lastAt < SEEK_WAIT_MS) {
    q.frame = requestAnimationFrame(() => flushSeek(q, video));
    return;
  }
  q.pending = null;
  q.lastAt = performance.now();
  if (p.fast && typeof v.fastSeek === "function") v.fastSeek(p.t);
  else v.currentTime = p.t;
}

/** Moves the playhead to the kept start when it stands outside the kept part (or at its very end). */
function intoKeptPart(v: HTMLVideoElement, trim: { start: number; end: number }) {
  if (v.readyState < HAVE_METADATA) return; // onLoadedMetadata puts it there
  if (v.currentTime < trim.start || v.currentTime >= trim.end - END_SLACK) v.currentTime = trim.start;
}

/**
 * One clip: the full-screen video (or photo), tap to play/pause, swipe for the next clip, the top
 * gradient and pill (the pill counts down the kept part as it plays), and the bottom row.
 */
function ClipView({ item, square, onSwipe }: { item: MediaItem; square: boolean; onSwipe: (dir: 1 | -1) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const [time, setTime] = useState(() => itemTrim(item).start);
  const [drag, setDrag] = useState<DragKind | null>(null);
  const [frames, setFrames] = useState<(string | undefined)[]>(() => Array(THUMB_COUNT).fill(undefined));
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const duration = item.duration ?? 0;
  const isVideo = item.type === "video" && duration > 0;
  const trim = itemTrim(item);
  const trimRef = useRef(trim);
  useEffect(() => {
    trimRef.current = trim;
  });
  const seeks = useRef<SeekQueue>({ pending: null, frame: 0, lastAt: 0 });
  useEffect(() => {
    const q = seeks.current;
    return () => cancelAnimationFrame(q.frame);
  }, []);

  /** The latest trim, straight from the store (handlers must never work from a render-time copy). */
  const readTrim = useCallback(() => itemTrim(useMediaStore.getState().items.find((i) => i.id === item.id) ?? item), [item]);

  // Filmstrip frames, extracted once per clip.
  useEffect(() => {
    if (!isVideo) return;
    const ctrl = new AbortController();
    void extractThumbnails(
      item.url,
      duration,
      (i, src) => setFrames((f) => f.map((v, j) => (j === i ? src : v))),
      ctrl.signal,
    );
    return () => ctrl.abort();
  }, [isVideo, item.url, duration]);

  const seek = (t: number, mode: SeekMode) => {
    if (!Number.isFinite(t)) return;
    setTime(t);
    queueSeek(seeks.current, () => videoRef.current, t, mode);
  };

  const active = isVideo && playing && !drag;

  // Play / pause. Tries with sound first; browsers that block it get the clip muted.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !isVideo) return;
    if (!active) {
      v.pause();
      return;
    }
    intoKeptPart(v, trimRef.current);
    let live = true;
    playWithFallback(
      v,
      () => live,
      () => setPlaying(false),
    );
    return () => {
      live = false;
    };
  }, [active, isVideo]);

  // Playhead and looping inside the kept part.
  useEffect(() => {
    if (!active) return;
    let id = 0;
    const loop = () => {
      const v = videoRef.current;
      if (v) {
        const { start, end } = trimRef.current;
        if (v.currentTime >= end - 0.03 || v.ended) {
          v.currentTime = start;
          if (v.paused) void v.play().catch(() => {});
        } else if (v.currentTime < start - 0.25) {
          v.currentTime = start; // e.g. a keyframe before the kept start after fastSeek
        }
        setTime(v.currentTime);
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [active]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (v && !playing) {
      // A tap is a user gesture: unmute and call play() right here, inside it. iOS only allows sound
      // when play() runs in the gesture itself (the effect below runs too late for that).
      v.muted = false;
      if (!drag) {
        intoKeptPart(v, trimRef.current);
        v.play().catch(() => {}); // a refusal is handled by the effect's play()
      }
    }
    setPlaying((p) => !p);
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) onSwipe(dx < 0 ? 1 : -1);
    else if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && isVideo) togglePlay();
  };

  return (
    <>
      <div
        className="absolute inset-0 touch-pan-y"
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={() => (swipe.current = null)}
      >
        {item.type === "video" ? (
          <video
            ref={videoRef}
            src={item.url}
            playsInline
            preload="auto"
            aria-label="Your clip"
            className="h-full w-full object-cover"
            onLoadedMetadata={(e) => {
              const p = seeks.current.pending;
              seeks.current.pending = null;
              e.currentTarget.currentTime = p ? p.t : trimRef.current.start;
            }}
          />
        ) : (
          <img src={item.url} alt="Your photo" draggable={false} className="h-full w-full object-cover" />
        )}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: CLIP_TINT }} />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[360px]"
          style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.7) 45%, #000 80%, #000 100%)" }}
        />
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/55 to-transparent"
        style={{ height: "calc(var(--top) + 114px)" }}
      />

      <div className="pointer-events-none absolute inset-x-[88px] flex flex-col items-center gap-2" style={{ top: "calc(var(--top) + 7px)" }}>
        <div className="flex h-[34px] items-center rounded-fest-pill bg-fest-primary px-3.5 text-[13px] font-bold tracking-[0.05em] tabular-nums text-fest-on-primary">
          {pillText({
            video: item.type === "video",
            start: trim.start,
            end: trim.end,
            time,
            trimming: drag === "start" || drag === "end",
          })}
        </div>
        {item.issue ? (
          <div className="rounded-lg bg-[#261512] px-2.5 py-1 text-xs font-extrabold uppercase text-[#FF6F66]">
            {issueLabel(item.issue)}
          </div>
        ) : null}
      </div>

      {isVideo ? (
        <div className="absolute left-5 right-5 flex gap-3" style={{ bottom: "calc(40px + env(safe-area-inset-bottom))" }}>
          <button
            type="button"
            aria-label={playing ? "Pause" : "Play"}
            onClick={togglePlay}
            className="flex h-[52px] w-11 shrink-0 items-center justify-center border border-white/15 bg-[rgba(9,18,23,0.6)] backdrop-blur-xl focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
            style={{ borderRadius: square ? 0 : 8 }}
          >
            {playing ? (
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="#FFFFFF">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            ) : (
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="#FFFFFF">
                <path d="M8 5.6v12.8a1 1 0 0 0 1.52.85l10.2-6.4a1 1 0 0 0 0-1.7L9.52 4.75A1 1 0 0 0 8 5.6z" />
              </svg>
            )}
          </button>
          <div className="min-w-0 flex-1">
            <TrimStrip
              duration={duration}
              start={trim.start}
              end={trim.end}
              time={time}
              frames={frames}
              square={square}
              readTrim={readTrim}
              onTrim={(t, moving) => useMediaStore.getState().setTrim(item.id, t, moving)}
              onSeek={(t, mode) => seek(t, mode)}
              onDragChange={setDrag}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}
