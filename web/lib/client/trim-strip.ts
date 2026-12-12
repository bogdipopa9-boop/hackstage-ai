// Geometry and text for the V2Review trim strip. The strip is 14 px handle, filmstrip, 14 px handle;
// positions along the filmstrip are fractions 0..1 of the clip.

/** Width of each trim handle (px); the filmstrip sits between them. */
export const HANDLE_W = 14;

/** Fraction of the clip under a pointer at clientX, for a strip whose box starts at `left` and is `width` wide. */
export function fractionAt(clientX: number, left: number, width: number): number {
  const inner = width - HANDLE_W * 2;
  if (inner <= 0) return 0;
  return (clientX - left - HANDLE_W) / inner;
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Pill text: kept length as m:ss, at least 0:01 (as in the mockup). */
export function lengthText(seconds: number): string {
  return mss(Math.max(1, Math.round(seconds)));
}

/** Tooltip / aria text: m:ss.t (tenths, rounded down). */
export function tenthsText(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const t = Math.floor((s - m * 60) * 10 + 1e-6) / 10;
  return `${m}:${t < 10 ? "0" : ""}${t.toFixed(1)}`;
}

function mss(total: number): string {
  const m = Math.floor(total / 60);
  const r = total - m * 60;
  return `${m}:${r < 10 ? "0" : ""}${r}`;
}

/**
 * Keyboard step for a trim handle, in seconds: arrows move 0.1 s (Shift: 1 s), Home / End jump to the
 * ends of the clip. Null for keys the handle doesn't use.
 */
export function keyDelta(key: string, shift: boolean, duration: number): number | null {
  const step = shift ? 1 : 0.1;
  switch (key) {
    case "ArrowLeft":
    case "ArrowDown":
      return -step;
    case "ArrowRight":
    case "ArrowUp":
      return step;
    case "Home":
      return -duration;
    case "End":
      return duration;
    default:
      return null;
  }
}

/** CSS length for a point at fraction f along the filmstrip (inside the two handles). */
export const along = (f: number) => `calc(${HANDLE_W}px + (100% - ${HANDLE_W * 2}px) * ${f})`;
/** CSS length for a span covering fraction f of the filmstrip. */
export const span = (f: number, extraPx = 0) => `calc((100% - ${HANDLE_W * 2}px) * ${f} + ${extraPx}px)`;

// ---------------------------------------------------------------------------------------------------
// Pill text (V2Review top row).

/** Playback restarts from the kept start when it stands this close to the kept end (s). */
export const END_SLACK = 0.05;

/**
 * Accent pill text. Photos: "PHOTO". While a trim handle is held: the kept length. Otherwise a
 * countdown of the time left in the kept part from the playhead (whole seconds, rounded up, so never
 * below 0:01 while anything is left); a playhead outside the kept part (or at its very end, where
 * play starts over) counts the whole kept part.
 */
export function pillText(p: { video: boolean; start: number; end: number; time: number; trimming: boolean }): string {
  if (!p.video) return "PHOTO";
  const kept = Math.max(0, p.end - p.start);
  if (p.trimming || kept === 0) return lengthText(kept); // kept 0: length not known yet
  const inside = p.time >= p.start && p.time < p.end - END_SLACK;
  return countdownText(inside ? p.end - p.time : kept);
}

/** Time left as m:ss, rounded up to whole seconds (0:00 only when nothing is left). */
export function countdownText(seconds: number): string {
  if (!(seconds > 0)) return "0:00";
  // The epsilon keeps float noise (7.0000001) from showing one second too many.
  return mss(Math.max(1, Math.ceil(seconds - 1e-3)));
}

// ---------------------------------------------------------------------------------------------------
// Multi-pointer bookkeeping for the trim strip: every finger (pointerId) controls only what it went
// down on, so the two handles can be dragged at once by two fingers.

/** What a pointer holds: a trim handle, or the filmstrip (scrubbing the playhead). */
export type DragKind = "start" | "end" | "scrub";

/** One held pointer: what it holds and where on it it was grabbed (fraction of the clip). */
export type Hold = { which: DragKind; off: number };

export type Holds = {
  /** Held pointers by pointerId. */
  readonly byPointer: Readonly<Record<number, Hold>>;
  /** A handle was held at some point since the strip was last idle (decides where play resumes). */
  readonly trimmed: boolean;
};

export const NO_HOLDS: Holds = { byPointer: {}, trimmed: false };

export type HoldAction =
  | { type: "down"; pointer: number; which: DragKind; off: number }
  | { type: "up"; pointer: number };

const handlesOf = (byPointer: Holds["byPointer"]) => Object.values(byPointer).filter((h) => h.which !== "scrub");

/**
 * down: a pointer takes what it went down on, unless that pointer is already held, the handle is held
 * by another finger, or it is the filmstrip while anything else is held (no scrubbing during a trim).
 * A handle taking over drops any scrub. Refused actions return the same object.
 * up (also cancel / lost capture): the pointer lets go; unknown pointers are ignored.
 */
export function holdsReducer(s: Holds, a: HoldAction): Holds {
  if (a.type === "up") {
    if (!(a.pointer in s.byPointer)) return s;
    const rest = { ...s.byPointer };
    delete rest[a.pointer];
    return { byPointer: rest, trimmed: s.trimmed };
  }
  if (a.pointer in s.byPointer) return s;
  const held = Object.values(s.byPointer);
  const idle = held.length === 0;
  if (a.which === "scrub") {
    if (!idle) return s;
    return { byPointer: { [a.pointer]: { which: "scrub", off: a.off } }, trimmed: false };
  }
  if (held.some((h) => h.which === a.which)) return s;
  const kept: Record<number, Hold> = {};
  for (const [id, h] of Object.entries(s.byPointer)) if (h.which !== "scrub") kept[Number(id)] = h;
  kept[a.pointer] = { which: a.which, off: a.off };
  return { byPointer: kept, trimmed: true };
}

export const holdOf = (s: Holds, pointer: number): Hold | undefined => s.byPointer[pointer];
export const isIdle = (s: Holds) => Object.keys(s.byPointer).length === 0;
/** What is held right now, for the tooltips and the playhead. */
export function heldKinds(s: Holds): { start: boolean; end: boolean; scrub: boolean } {
  const held = Object.values(s.byPointer);
  return {
    start: held.some((h) => h.which === "start"),
    end: held.some((h) => h.which === "end"),
    scrub: held.some((h) => h.which === "scrub"),
  };
}
/** One word for the screen: a handle is held ("start" before "end"), only scrubbing, or nothing. */
export function dragKindOf(s: Holds): DragKind | null {
  const k = heldKinds(s);
  return k.start ? "start" : k.end ? "end" : k.scrub ? "scrub" : null;
}
export const isTrimming = (s: Holds) => handlesOf(s.byPointer).length > 0;

/** Where on the thing it holds a pointer at fraction f grabs it (so a handle doesn't jump to the finger). */
export function grabOffset(which: DragKind, f: number, trim: { start: number; end: number }, duration: number): number {
  if (which === "scrub" || !(duration > 0)) return 0;
  return f - (which === "start" ? trim.start : trim.end) / duration;
}

/**
 * A held pointer moved to fraction f of the clip. Always computed from the latest trim (never from a
 * render-time copy) so two fingers never undo each other's work; handles stay minGap apart.
 * Returns the new trim (null for scrubbing) and the time the video should show.
 */
export function moveHold(
  hold: Hold,
  f: number,
  trim: { start: number; end: number },
  duration: number,
  minGap: number,
): { trim: { start: number; end: number } | null; at: number } {
  const t = (f - hold.off) * duration;
  if (hold.which === "start") {
    const s = clamp(t, 0, Math.max(0, trim.end - minGap));
    return { trim: { start: s, end: trim.end }, at: s };
  }
  if (hold.which === "end") {
    const e = clamp(t, Math.min(duration, trim.start + minGap), duration);
    return { trim: { start: trim.start, end: e }, at: e };
  }
  return { trim: null, at: clamp(t, trim.start, trim.end) };
}
