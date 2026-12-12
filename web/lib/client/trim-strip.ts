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
