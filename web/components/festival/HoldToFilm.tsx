"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent, type Ref } from "react";
import { useRecorder, type RecordMode, type RecordSource, type Recording } from "@/lib/client/camera";
import {
  dragAxis,
  LOCK_TRACK,
  lockKnobX,
  lockSlideProgress,
  MIN_CLIP_S,
  TAP_SLOP_PX,
  zoomDragMove,
  zoomDragStart,
  zoomLabel,
  type DragAxis,
  type ZoomDrag,
} from "@/lib/client/capture-gestures";
import { formatDuration } from "@/lib/client/format";
import { GLASS } from "./RoundButton";

/** V2Capture: 92 px record button, 52 px above the bottom edge (the flip button lines up with its centre). */
export const RECORD_SIZE = 92;
export const RECORD_BOTTOM = 52;

/** Record button centre above the bottom edge: the slide-to-lock row lines up with it. */
const ROW_Y = RECORD_BOTTOM + RECORD_SIZE / 2;

/**
 * Slide-to-lock affordance (geometry in LOCK_TRACK, px from the record centre, to the right in the same row):
 * a glass pill with drifting chevrons from TRACK_START, ending under a round lock target centred LOCK_X out.
 * Its box spans TRACK_START to the target's right edge and is as tall as the target.
 */
const { start: TRACK_START, height: TRACK_H, targetX: LOCK_X, targetSize: LOCK_SIZE } = LOCK_TRACK;
const TRACK_W = LOCK_X + TRACK_H / 2 - TRACK_START;
const BOX_W = LOCK_X + LOCK_SIZE / 2 - TRACK_START;
/** Lock target's left edge inside the box. */
const LOCK_LEFT = LOCK_X - LOCK_SIZE / 2 - TRACK_START;
/** White knob riding the fill's leading edge. */
const KNOB = TRACK_H - 8;
/** The lock target grows by up to this as the finger slides. */
const LOCK_GROW = 0.15;

/** Set once the person has locked a recording on this device: the "Slide to lock" words stop showing. */
const LEARNED_KEY = "crowdcut-slide-lock-learned";

const EASE_OUT = "cubic-bezier(0.2, 0.8, 0.2, 1)";

/** Padlock shackle, open (right leg out of the body) and closed. 24 px viewBox, body from y=11. */
const SHACKLE_OPEN = "M8 11V7a4 4 0 0 1 7.75-1.4";
const SHACKLE_SHUT = "M8 11V7a4 4 0 0 1 8 0v4";

/** Recording now: how (canvas: flip and zoom work) and whether lifting the finger still stops it. */
export type FilmingState = { mode: RecordMode; locked: boolean };

type Press = {
  id: number;
  x: number;
  y: number;
  moved: boolean;
  /** Pressed while locked: a tap stops, a slide zooms. */
  stopOnTap: boolean;
  drag: ZoomDrag;
  /** Picked once per press: "x" slides to lock, "y" zooms. */
  axis: DragAxis;
};

/** Pointer released over the element it pressed (a touch slid off the button doesn't count). */
function releasedInside(e: PointerEvent<HTMLElement>): boolean {
  const r = e.currentTarget.getBoundingClientRect();
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
}

function lockLearned(): boolean {
  try {
    return localStorage.getItem(LEARNED_KEY) === "1";
  } catch {
    return false;
  }
}

function reducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function canAnimate(el: Element | null): el is Element {
  return !!el && typeof el.animate === "function";
}

/** The track comes out of the record button when recording starts (a fade only with reduced motion). */
function growIn(el: HTMLElement | null) {
  if (!canAnimate(el)) return;
  const still = reducedMotion();
  el.animate(
    still
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [
          { opacity: 0, transform: "translateX(-28px) scale(0.6)" },
          { opacity: 1, transform: "none" },
        ],
    { duration: still ? 160 : 280, easing: EASE_OUT },
  );
}

/** Words above the track fade in a beat after it. */
function fadeIn(el: HTMLElement | null) {
  if (canAnimate(el)) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 120, fill: "backwards" });
}

/** "› › ›" drifting toward the lock, one after another, forever (still with reduced motion). */
function drift(el: SVGSVGElement | null, i: number) {
  if (!canAnimate(el) || reducedMotion()) return;
  el.animate(
    [
      { opacity: 0.2, transform: "translateX(-3px)" },
      { opacity: 1, transform: "translateX(1px)", offset: 0.35 },
      { opacity: 0.2, transform: "translateX(4px)", offset: 0.7 },
      { opacity: 0.2, transform: "translateX(4px)" },
    ],
    { duration: 1200, delay: i * 160, iterations: Infinity, easing: "ease-in-out", fill: "backwards" },
  );
}
/** Stable ref callbacks (an inline arrow would restart the drift on every render). */
const CHEVRON_REFS = [0, 1, 2].map((i) => (el: SVGSVGElement | null) => drift(el, i));

/** The "Locked" chip pops in as the track folds away (a fade only with reduced motion). */
function chipIn(el: HTMLElement | null) {
  if (!canAnimate(el)) return;
  const still = reducedMotion();
  el.animate(
    still
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [
          { opacity: 0, transform: "scale(0.6)" },
          { opacity: 1, transform: "scale(1.12)", offset: 0.6 },
          { opacity: 1, transform: "none" },
        ],
    { duration: still ? 160 : 300, delay: still ? 220 : 420, easing: "ease-out", fill: "backwards" },
  );
}

/**
 * The lock: the shackle drops shut (0-150 ms), the target pops to 1.38x and back with an accent flash ring
 * (110-570 ms), then the whole track folds back into the record button and fades (440-660 ms). With reduced
 * motion: no drop, pop or flash, the track just fades (220-420 ms). Returns when it can unmount.
 */
function playLock(parts: {
  box: HTMLElement | null;
  cap: HTMLElement | null;
  flash: HTMLElement | null;
  shackle: SVGPathElement | null;
}): number {
  const { box, cap, flash, shackle } = parts;
  if (reducedMotion()) {
    if (canAnimate(box)) box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: 220, fill: "forwards" });
    return 440;
  }
  if (canAnimate(shackle)) {
    shackle.animate([{ transform: "translateY(-3px)" }, { transform: "none" }], {
      duration: 150,
      easing: "cubic-bezier(0.5, 0, 1, 1)",
    });
  }
  if (canAnimate(cap)) {
    cap.animate(
      [{ transform: `scale(${1 + LOCK_GROW})` }, { transform: "scale(1.38)", offset: 0.4 }, { transform: "scale(1)" }],
      { duration: 340, delay: 110, easing: "ease-out", fill: "backwards" },
    );
  }
  if (canAnimate(flash)) {
    flash.animate(
      [
        { opacity: 0.75, transform: "scale(1)" },
        { opacity: 0, transform: "scale(2.4)" },
      ],
      { duration: 460, delay: 110, easing: "cubic-bezier(0, 0, 0.2, 1)" },
    );
  }
  if (canAnimate(box)) {
    box.animate(
      [
        { opacity: 1, transform: "none" },
        { opacity: 0, transform: "translateX(-28px) scale(0.7)" },
      ],
      { duration: 220, delay: 440, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" },
    );
  }
  return 680;
}

/**
 * White record button (V2Capture). Press and hold: records (pointer capture, so the finger can slide off);
 * lift: stops (under MIN_CLIP_S: discarded with a hint). While holding, a slide-to-lock track runs from the
 * button to a lock target on its right: sliding the holding finger LOCK_SLIDE_PX right locks at once (no need
 * to lift; tapping the target with another finger locks too). Locked, the recording keeps going without the
 * finger; the button turns into a stop square and one tap on it stops. Sliding up zooms in, down zooms out
 * (canvas recording only). Each drag picks one axis after a small dead zone, so a slide to lock never zooms
 * and a zoom never locks. Auto-stops at 60 s. The first press may only ask for camera permission.
 */
export function HoldToFilm({
  preview = false,
  startCamera,
  source,
  zoom,
  getZoom,
  setZoom,
  onFilmingChange,
  onRecorded,
}: {
  preview?: boolean;
  startCamera: () => Promise<boolean>;
  source: () => RecordSource;
  zoom: number;
  getZoom: () => number;
  setZoom: (z: number) => void;
  onFilmingChange: (state: FilmingState | null) => void;
  onRecorded: (rec: Recording) => void;
}) {
  const [filming, setFilming] = useState<FilmingState | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  /** Slide-to-lock progress of the holding finger, 0..1 (drives the fill, the knob and the target). */
  const [slide, setSlide] = useState(0);
  /** The lock animation is playing: the track stays up a moment after locking. */
  const [sealing, setSealing] = useState(false);
  /** Show the "Slide to lock" words (until the first lock on this device). */
  const [lockTip, setLockTip] = useState(false);
  /** Same as `filming`, for event handlers and timers. */
  const filmingRef = useRef<FilmingState | null>(null);
  const press = useRef<Press | null>(null);
  const sealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const capRef = useRef<HTMLSpanElement>(null);
  const flashRef = useRef<HTMLSpanElement>(null);
  const shackleRef = useRef<SVGPathElement>(null);
  const finishRef = useRef<() => void>(() => {});
  const autoStop = useCallback(() => finishRef.current(), []);
  const { start: startRecording, stop: stopRecording, elapsed, isRecording } = useRecorder(autoStop);

  const update = useCallback(
    (s: FilmingState | null) => {
      filmingRef.current = s;
      setFilming(s);
      onFilmingChange(s);
    },
    [onFilmingChange],
  );

  const clearSealTimer = useCallback(() => {
    if (sealTimer.current) clearTimeout(sealTimer.current);
    sealTimer.current = null;
  }, []);

  const lock = useCallback(() => {
    const s = filmingRef.current;
    if (!s || s.locked) return;
    update({ ...s, locked: true });
    setSlide(0);
    setLockTip(false);
    try {
      localStorage.setItem(LEARNED_KEY, "1");
    } catch {
      // private mode / storage off: the words just keep showing
    }
    navigator.vibrate?.(15);
    const ms = playLock({ box: boxRef.current, cap: capRef.current, flash: flashRef.current, shackle: shackleRef.current });
    clearSealTimer();
    setSealing(true);
    sealTimer.current = setTimeout(() => {
      sealTimer.current = null;
      setSealing(false);
    }, ms);
  }, [update, clearSealTimer]);

  const finish = useCallback(async () => {
    press.current = null;
    setSlide(0);
    clearSealTimer();
    setSealing(false);
    if (!isRecording()) return;
    update(null);
    const rec = await stopRecording();
    if (!rec) return;
    if (rec.durationS < MIN_CLIP_S || rec.file.size === 0) {
      setHint("Hold the button to film");
      return;
    }
    onRecorded(rec);
  }, [clearSealTimer, isRecording, update, stopRecording, onRecorded]);

  useEffect(() => {
    finishRef.current = () => void finish();
  }, [finish]);

  useEffect(() => clearSealTimer, [clearSealTimer]);
  // Unmounted mid-recording (the recorder stops itself): don't leave the screen in its filming look.
  useEffect(() => () => onFilmingChange(null), [onFilmingChange]);

  const onDown = async (e: PointerEvent<HTMLButtonElement>) => {
    if (preview || press.current) return; // one finger at a time
    e.preventDefault();
    // Synchronously, before any await: every later move of this finger comes here, wherever it goes.
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore (synthetic events)
    }
    const p: Press = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      stopOnTap: !!filmingRef.current,
      drag: zoomDragStart(e.clientY, getZoom()),
      axis: null,
    };
    press.current = p;
    setSlide(0);
    if (p.stopOnTap) return;
    setHint(null);
    const ok = await startCamera();
    if (!ok) return;
    if (press.current !== p) {
      // Released while the camera was starting (or asking for permission).
      setHint("Hold the button to film");
      return;
    }
    const mode = startRecording(source(), getZoom);
    if (!mode) {
      setHint("This browser can't record video. Use + instead.");
      return;
    }
    update({ mode, locked: false });
    setLockTip(!lockLearned());
  };

  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (Math.hypot(dx, dy) > TAP_SLOP_PX) p.moved = true;
    // Horizontal and vertical never mix: the axis is picked once per press, after the dead zone.
    p.axis = dragAxis(p.axis, dx, dy);
    const s = filmingRef.current;
    if (!s) return;
    if (p.axis === "x") {
      if (s.locked || p.stopOnTap) return;
      // Locks the moment it gets there, finger still down; sliding back first un-fills.
      const progress = lockSlideProgress(dx);
      if (progress >= 1) lock();
      else setSlide(Math.round(progress * 100) / 100);
      return;
    }
    if (p.axis !== "y" || s.mode !== "canvas") return;
    const next = zoomDragMove(p.drag, e.clientY);
    p.drag = next.drag;
    setZoom(next.zoom);
  };

  const onUp = (e: PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    press.current = null;
    const s = filmingRef.current;
    if (!s) return; // not recording (yet)
    if (p.stopOnTap) {
      if (!p.moved && !cancelled) void finish();
      return;
    }
    // A hold: lifting stops it, unless this same slide locked it.
    if (s.locked) return;
    void finish();
  };

  const recording = filming !== null;
  const locked = filming?.locked ?? false;
  const level = zoomLabel(zoom);
  const showTrack = recording && (!locked || sealing);
  /** Locking: everything shows "full" while the lock animation plays. */
  const progress = sealing ? 1 : slide;
  const knobLeft = lockKnobX(progress) - TRACK_START - KNOB / 2;
  const fillRight = lockKnobX(progress) + TRACK_H / 2 - TRACK_START;
  const fillOpacity = Math.min(1, progress * 5);

  return (
    <>
      {recording || hint ? (
        <div
          className="pointer-events-none absolute inset-x-0 flex flex-col items-center gap-2"
          style={{ bottom: `calc(${RECORD_BOTTOM}px + ${RECORD_SIZE}px + 24px + env(safe-area-inset-bottom))` }}
        >
          {recording ? (
            <>
              {level ? (
                <div className="rounded-full bg-black/45 px-2.5 py-1 text-xs font-bold tabular-nums text-white">{level}</div>
              ) : null}
              <div className="flex items-center gap-2 text-sm font-bold tabular-nums text-white">
                <span className="h-2 w-2 rounded-full bg-[#FF3B30]" />
                {formatDuration(elapsed)} / 1:00
                {locked ? (
                  <span
                    ref={chipIn}
                    className="ml-1 flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-xs font-semibold"
                  >
                    <LockIcon />
                    Locked
                  </span>
                ) : null}
              </div>
            </>
          ) : (
            <div className="text-sm font-semibold text-white/75">{hint}</div>
          )}
        </div>
      ) : null}
      {showTrack ? (
        <div
          ref={boxRef}
          className="pointer-events-none absolute"
          style={{
            left: `calc(50% + ${TRACK_START}px)`,
            bottom: `calc(${ROW_Y - LOCK_SIZE / 2}px + env(safe-area-inset-bottom))`,
            width: BOX_W,
            height: LOCK_SIZE,
            transformOrigin: "left center",
          }}
        >
          <div ref={growIn} className="absolute inset-0" style={{ transformOrigin: "left center" }}>
            {lockTip && !locked ? (
              <span
                ref={fadeIn}
                className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap text-xs font-semibold text-white/90 [text-shadow:0_1px_3px_rgba(0,0,0,0.7)]"
              >
                Slide to lock
              </span>
            ) : null}
            <span
              aria-hidden="true"
              className="absolute left-0 flex items-center overflow-hidden rounded-full border border-white/15 bg-[rgba(9,18,23,0.6)] backdrop-blur-xl"
              style={{ top: (LOCK_SIZE - TRACK_H) / 2, width: TRACK_W, height: TRACK_H }}
            >
              <span className="flex items-center justify-center gap-[3px]" style={{ width: LOCK_LEFT }}>
                {CHEVRON_REFS.map((ref, i) => (
                  <svg
                    key={i}
                    ref={ref}
                    width="9"
                    height="12"
                    viewBox="0 0 9 12"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ opacity: 0.7 }}
                  >
                    <path d="M2.5 2l4 4-4 4" />
                  </svg>
                ))}
              </span>
              {/* Accent fill up to just past the knob; a full-width pill slid left, clipped by the track. */}
              <span
                className="absolute inset-y-0 left-0 rounded-full bg-fest-primary motion-safe:transition-[opacity,transform] motion-safe:duration-75"
                style={{ width: TRACK_W, transform: `translateX(${fillRight - TRACK_W}px)`, opacity: fillOpacity }}
              />
              <span
                className="absolute rounded-full bg-white motion-safe:transition-[opacity,transform] motion-safe:duration-75"
                style={{
                  top: (TRACK_H - KNOB) / 2 - 1,
                  left: 0,
                  width: KNOB,
                  height: KNOB,
                  transform: `translateX(${knobLeft}px)`,
                  opacity: fillOpacity,
                  boxShadow: "0 0 0 2px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.35)",
                }}
              />
            </span>
            <span
              ref={flashRef}
              aria-hidden="true"
              className="absolute top-0 rounded-full bg-fest-primary opacity-0"
              style={{ left: LOCK_LEFT, width: LOCK_SIZE, height: LOCK_SIZE }}
            />
            <button
              type="button"
              aria-label="Lock recording"
              data-no-press=""
              // Locks on pointer up: iOS sends no click for a second finger (the first one holding record).
              // Keyboard clicks (detail 0) still lock; pointer clicks were handled on pointer up.
              onPointerUp={(e) => releasedInside(e) && lock()}
              onClick={(e) => e.detail === 0 && lock()}
              onContextMenu={(e) => e.preventDefault()}
              className="pointer-events-auto absolute top-0 touch-none select-none p-0"
              style={{ left: LOCK_LEFT, width: LOCK_SIZE, height: LOCK_SIZE, WebkitTouchCallout: "none" }}
            >
              <span
                ref={capRef}
                aria-hidden="true"
                className={`${GLASS} relative h-full w-full overflow-hidden motion-safe:transition-transform motion-safe:duration-100 motion-safe:ease-out`}
                style={{ transform: `scale(${sealing ? 1 : 1 + LOCK_GROW * progress})` }}
              >
                <span
                  className="absolute inset-0 rounded-full bg-fest-primary motion-safe:transition-[transform,opacity] motion-safe:duration-100 motion-safe:ease-out"
                  style={{ transform: `scale(${progress})`, opacity: progress > 0 ? 0.35 + 0.65 * progress : 0 }}
                />
                <LockIcon
                  size={20}
                  color={progress >= 0.6 ? "var(--c-on-primary)" : "#fff"}
                  open={!locked}
                  shackleRef={shackleRef}
                />
              </span>
            </button>
          </div>
        </div>
      ) : null}
      <button
        type="button"
        aria-label={locked ? "Stop filming" : "Hold to film"}
        draggable={false}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={(e) => onUp(e)}
        onPointerCancel={(e) => onUp(e, true)}
        // Capture lost without a pointerup: end the press so the button can't get stuck.
        onLostPointerCapture={(e) => onUp(e, true)}
        onContextMenu={(e) => e.preventDefault()}
        // touch-none on the button itself (not only the screen): a sideways slide must stay a pointer drag.
        className="no-callout absolute left-1/2 flex touch-none select-none items-center justify-center rounded-full transition-[transform,background] duration-200"
        style={{
          width: RECORD_SIZE,
          height: RECORD_SIZE,
          bottom: `calc(${RECORD_BOTTOM}px + env(safe-area-inset-bottom))`,
          background: recording ? "rgba(255,255,255,0.16)" : "#FFFFFF",
          boxShadow: recording
            ? "inset 0 0 0 4px #FFFFFF"
            : "inset 0 0 0 5px #FFFFFF, inset 0 0 0 7px rgba(0,0,0,0.16)",
          transform: `translateX(-50%) scale(${recording ? 1.1 : 1})`,
          WebkitTouchCallout: "none",
        }}
      >
        {recording ? (
          <span
            aria-hidden="true"
            className={`bg-[#FF3B30] transition-all duration-200 ${locked ? "h-[28px] w-[28px] rounded-[7px]" : "h-[30px] w-[30px] rounded-full"}`}
          />
        ) : null}
      </button>
    </>
  );
}

function LockIcon({
  size = 11,
  color = "#fff",
  open = false,
  shackleRef,
}: {
  size?: number;
  color?: string;
  open?: boolean;
  shackleRef?: Ref<SVGPathElement>;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={size > 11 ? 2.2 : 2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="relative overflow-visible"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path ref={shackleRef} d={open ? SHACKLE_OPEN : SHACKLE_SHUT} />
    </svg>
  );
}
