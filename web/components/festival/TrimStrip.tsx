"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { MIN_TRIM_FRACTION } from "@/lib/trim";
import { along, clamp, fractionAt, HANDLE_W, keyDelta, span, tenthsText } from "@/lib/client/trim-strip";

export type DragKind = "start" | "end" | "scrub";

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
  onTrim: (trim: { start: number; end: number }, moving: "start" | "end") => void;
  onSeek: (seconds: number) => void;
  onDragChange: (drag: DragKind | null) => void;
};

/**
 * V2Review trim strip: filmstrip of the clip, dimmed outside the kept part, accent frame and handles
 * around it, white playhead, time tooltip while dragging. Handles work with pointer and keyboard and
 * stay MIN_TRIM_FRACTION of the clip apart.
 */
export function TrimStrip({ duration, start, end, time, frames, square, onTrim, onSeek, onDragChange }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ which: DragKind; off: number } | null>(null);
  const [drag, setDrag] = useState<DragKind | null>(null);
  const [tipAt, setTipAt] = useState(0);

  const d = duration;
  const minGap = d * MIN_TRIM_FRACTION;
  const fs = start / d;
  const fe = end / d;
  const r = square ? "0px" : "8px";

  const frac = (e: PointerEvent) => {
    const box = boxRef.current?.getBoundingClientRect();
    return box ? fractionAt(e.clientX, box.left, box.width) : 0;
  };

  const setDragging = (which: DragKind | null) => {
    setDrag(which);
    onDragChange(which);
  };

  const apply = (which: DragKind, seconds: number) => {
    if (which === "start") {
      const s = clamp(seconds, 0, end - minGap);
      onTrim({ start: s, end }, "start");
      setTipAt(s);
    } else if (which === "end") {
      const e = clamp(seconds, start + minGap, d);
      onTrim({ start, end: e }, "end");
      setTipAt(e);
    } else {
      const t = clamp(seconds, start, end);
      onSeek(t);
      setTipAt(t);
    }
  };

  const down = (which: DragKind, e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // synthetic events
    }
    const f = frac(e);
    const base = which === "start" ? fs : which === "end" ? fe : f;
    dragRef.current = { which, off: which === "scrub" ? 0 : f - base };
    setDragging(which);
    apply(which, base * d);
  };

  const move = (e: PointerEvent<HTMLElement>) => {
    const g = dragRef.current;
    if (!g) return;
    apply(g.which, (frac(e) - g.off) * d);
  };

  const up = () => {
    const g = dragRef.current;
    if (!g) return;
    dragRef.current = null;
    setDragging(null);
    // After moving the end, play the kept part again from its start (as in the mockup).
    if (g.which === "end") onSeek(start);
  };

  const key = (which: "start" | "end", e: KeyboardEvent<HTMLDivElement>) => {
    const delta = keyDelta(e.key, e.shiftKey, d);
    if (delta === null) return;
    e.preventDefault();
    if (which === "start") {
      const s = clamp(start + delta, 0, end - minGap);
      onTrim({ start: s, end }, "start");
      onSeek(s);
    } else {
      onTrim({ start, end: clamp(end + delta, start + minGap, d) }, "end");
      onSeek(start);
    }
  };

  const trimming = drag === "start" || drag === "end";
  const handle = (which: "start" | "end") => ({
    role: "slider" as const,
    tabIndex: 0,
    "aria-label": which === "start" ? "Trim start" : "Trim end",
    "aria-valuemin": which === "start" ? 0 : Number(start.toFixed(1)),
    "aria-valuemax": which === "start" ? Number(end.toFixed(1)) : Number(d.toFixed(1)),
    "aria-valuenow": Number((which === "start" ? start : end).toFixed(1)),
    "aria-valuetext": `Clip ${which === "start" ? "starts" : "ends"} at ${tenthsText(which === "start" ? start : end)}`,
  });

  return (
    <div ref={boxRef} className="relative h-[52px] select-none">
      <div
        className="absolute inset-y-0 flex cursor-pointer touch-none overflow-hidden bg-[#111111]"
        style={{ left: HANDLE_W, right: HANDLE_W }}
        onPointerDown={(e) => down("scrub", e)}
        onPointerMove={(e) => move(e)}
        onPointerUp={() => up()}
        onPointerCancel={() => up()}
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
        onPointerUp={() => up()}
        onPointerCancel={() => up()}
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
        onPointerUp={() => up()}
        onPointerCancel={() => up()}
        onKeyDown={(e) => key("end", e)}
        className="trim-handle absolute inset-y-0 flex touch-none cursor-ew-resize items-center justify-center bg-fest-primary outline-none focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
        style={{ left: along(fe), width: HANDLE_W, borderRadius: square ? 0 : "0 8px 8px 0" }}
      >
        <svg aria-hidden="true" width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="var(--c-on-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none">
          <path d="M2 2l4 5-4 5" />
        </svg>
      </div>

      {drag ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-7 w-16 -translate-x-1/2 text-center text-xs font-bold tabular-nums tracking-[0.03em] text-white"
          style={{ left: along(clamp(tipAt / d, 0, 1)) }}
        >
          {tenthsText(tipAt)}
        </div>
      ) : null}
    </div>
  );
}
