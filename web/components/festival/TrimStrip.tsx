"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { MIN_TRIM_FRACTION, type Trim } from "@/lib/trim";
import {
  along,
  clamp,
  dragKindOf,
  fractionAt,
  grabOffset,
  HANDLE_W,
  heldKinds,
  holdOf,
  holdsReducer,
  isIdle,
  keyDelta,
  moveHold,
  NO_HOLDS,
  span,
  tenthsText,
  type DragKind,
  type Holds,
} from "@/lib/client/trim-strip";

export type { DragKind };

/** "fast": while a finger moves (coalesced, fastSeek where it exists); "exact": now, frame-accurate. */
export type SeekMode = "fast" | "exact";

type Props = {
  duration: number;
  start: number;
  end: number;
  /** Playhead, seconds. */
  time: number;
  /** One src per filmstrip slot; undefined slots stay dark until extracted. */
  frames: (string | undefined)[];
  /** Square festivals (0 px buttons) get square corners. */
  square: boolean;
  /** The latest trim (from the store). Read in handlers so two fingers never work from a stale copy. */
  readTrim: () => Trim;
  onTrim: (trim: Trim, moving: "start" | "end") => void;
  onSeek: (seconds: number, mode: SeekMode) => void;
  /** What is held (a handle wins over scrubbing), null once the last finger lifts. */
  onDragChange: (drag: DragKind | null) => void;
};

/**
 * V2Review trim strip: filmstrip of the clip, dimmed outside the kept part, accent frame and handles
 * around it, white playhead, time tooltips while dragging. Handles work with pointer and keyboard and
 * stay MIN_TRIM_FRACTION of the clip apart. Each finger (pointerId) only moves what it went down on,
 * so both handles can be dragged at once; the filmstrip doesn't scrub while a handle is held.
 */
export function TrimStrip({ duration, start, end, time, frames, square, readTrim, onTrim, onSeek, onDragChange }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  // Bookkeeping for handlers (always current) and a copy for rendering.
  const holdsRef = useRef<Holds>(NO_HOLDS);
  const [holds, setHolds] = useState<Holds>(NO_HOLDS);
  // Last scrub position, where play resumes after scrubbing.
  const scrubAt = useRef(0);

  const d = duration;
  const minGap = d * MIN_TRIM_FRACTION;
  const fs = start / d;
  const fe = end / d;
  const r = square ? "0px" : "8px";

  const frac = (e: PointerEvent) => {
    const box = boxRef.current?.getBoundingClientRect();
    return box ? fractionAt(e.clientX, box.left, box.width) : 0;
  };

  const commit = (next: Holds) => {
    const prev = holdsRef.current;
    if (next === prev) return;
    holdsRef.current = next;
    setHolds(next);
    const was = dragKindOf(prev);
    const now = dragKindOf(next);
    if (isIdle(next)) {
      // Last finger up: play resumes inside the kept part (from its start after a trim).
      onSeek(next.trimmed ? readTrim().start : scrubAt.current, "exact");
    }
    if (was !== now) onDragChange(now);
  };

  const apply = (which: DragKind, f: number, off: number) => {
    const t = readTrim();
    const res = moveHold({ which, off }, f, t, d, minGap);
    if (res.trim && which !== "scrub" && (res.trim.start !== t.start || res.trim.end !== t.end)) onTrim(res.trim, which);
    if (which === "scrub") scrubAt.current = res.at;
    onSeek(res.at, "fast");
  };

  const down = (which: DragKind, e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    const f = frac(e);
    const off = grabOffset(which, f, readTrim(), d);
    const next = holdsReducer(holdsRef.current, { type: "down", pointer: e.pointerId, which, off });
    if (next === holdsRef.current) return; // refused: this finger controls nothing
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // synthetic events
    }
    commit(next);
    apply(which, f, off);
  };

  const move = (e: PointerEvent<HTMLElement>) => {
    const h = holdOf(holdsRef.current, e.pointerId);
    if (h) apply(h.which, frac(e), h.off);
  };

  // pointerup, pointercancel and lostpointercapture all end that one pointer (idempotent).
  const up = (e: PointerEvent<HTMLElement>) => {
    commit(holdsReducer(holdsRef.current, { type: "up", pointer: e.pointerId }));
  };

  const key = (which: "start" | "end", e: KeyboardEvent<HTMLDivElement>) => {
    const delta = keyDelta(e.key, e.shiftKey, d);
    if (delta === null) return;
    e.preventDefault();
    const t = readTrim();
    if (which === "start") {
      const s = clamp(t.start + delta, 0, t.end - minGap);
      onTrim({ start: s, end: t.end }, "start");
      onSeek(s, "exact");
    } else {
      onTrim({ start: t.start, end: clamp(t.end + delta, t.start + minGap, d) }, "end");
      onSeek(t.start, "exact");
    }
  };

  const held = heldKinds(holds);
  const trimming = held.start || held.end;
  const handle = (which: "start" | "end") => ({
    role: "slider" as const,
    tabIndex: 0,
    "aria-label": which === "start" ? "Trim start" : "Trim end",
    "aria-valuemin": which === "start" ? 0 : Number(start.toFixed(1)),
    "aria-valuemax": which === "start" ? Number(end.toFixed(1)) : Number(d.toFixed(1)),
    "aria-valuenow": Number((which === "start" ? start : end).toFixed(1)),
    "aria-valuetext": `Clip ${which === "start" ? "starts" : "ends"} at ${tenthsText(which === "start" ? start : end)}`,
  });
  // Time tooltips: one per held thing. With both handles held they sit outside the pair so they never overlap.
  const both = held.start && held.end;
  const tips: { at: number; shift: string }[] = [];
  if (held.start) tips.push({ at: start, shift: both ? "calc(-100% + 8px)" : "-50%" });
  if (held.end) tips.push({ at: end, shift: both ? "-8px" : "-50%" });
  if (held.scrub && !trimming) tips.push({ at: time, shift: "-50%" });

  return (
    <div ref={boxRef} className="relative h-[52px] select-none">
      <div
        className="absolute inset-y-0 flex cursor-pointer touch-none overflow-hidden bg-[#111111]"
        style={{ left: HANDLE_W, right: HANDLE_W }}
        onPointerDown={(e) => down("scrub", e)}
        onPointerMove={(e) => move(e)}
        onPointerUp={(e) => up(e)}
        onPointerCancel={(e) => up(e)}
        onLostPointerCapture={(e) => up(e)}
      >
        {frames.map((src, i) =>
          src ? (
            <img key={i} src={src} alt="" draggable={false} className="pointer-events-none block h-[52px] min-w-0 flex-1 object-cover" />
          ) : (
            <span key={i} className="block h-[52px] min-w-0 flex-1" />
          ),
        )}
      </div>

      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 bg-black/[0.62]" style={{ left: HANDLE_W, width: span(fs) }} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 bg-black/[0.62]" style={{ right: HANDLE_W, width: span(1 - fe) }} />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 box-border border-y-[3px] border-fest-primary"
        style={{ left: span(fs), width: span(fe - fs, HANDLE_W * 2), borderRadius: r }}
      />

      {!trimming ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-1.5 h-16 w-[3px] rounded-sm bg-white shadow-[0_0_6px_rgba(0,0,0,0.6)]"
          style={{ left: `calc(${along(clamp(time / d, 0, 1))} - 1.5px)` }}
        />
      ) : null}

      <div
        {...handle("start")}
        onPointerDown={(e) => down("start", e)}
        onPointerMove={(e) => move(e)}
        onPointerUp={(e) => up(e)}
        onPointerCancel={(e) => up(e)}
        onLostPointerCapture={(e) => up(e)}
        onKeyDown={(e) => key("start", e)}
        className="trim-handle absolute inset-y-0 flex touch-none cursor-ew-resize items-center justify-center bg-fest-primary outline-none focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
        style={{ left: span(fs), width: HANDLE_W, borderRadius: square ? 0 : "8px 0 0 8px" }}
      >
        <svg aria-hidden="true" width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="var(--c-on-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none">
          <path d="M6 2L2 7l4 5" />
        </svg>
      </div>
      <div
        {...handle("end")}
        onPointerDown={(e) => down("end", e)}
        onPointerMove={(e) => move(e)}
        onPointerUp={(e) => up(e)}
        onPointerCancel={(e) => up(e)}
        onLostPointerCapture={(e) => up(e)}
        onKeyDown={(e) => key("end", e)}
        className="trim-handle absolute inset-y-0 flex touch-none cursor-ew-resize items-center justify-center bg-fest-primary outline-none focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
        style={{ left: along(fe), width: HANDLE_W, borderRadius: square ? 0 : "0 8px 8px 0" }}
      >
        <svg aria-hidden="true" width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="var(--c-on-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none">
          <path d="M2 2l4 5-4 5" />
        </svg>
      </div>

      {tips.map(({ at, shift }, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="pointer-events-none absolute -top-7 w-16 text-center text-xs font-bold tabular-nums tracking-[0.03em] text-white"
          style={{
            left: along(clamp(at / d, 0, 1)),
            transform: `translateX(${shift})`,
            textAlign: shift === "-50%" ? "center" : i === 0 ? "right" : "left",
          }}
        >
          {tenthsText(at)}
        </div>
      ))}
    </div>
  );
}
