export function parseHex(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

export function toHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio, 1..21. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return toHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/** Moves the foreground's lightness away from the background until the ratio reaches `min`. */
export function adjustForeground(fg: string, bg: string, min = 4.5): string {
  if (contrastRatio(fg, bg) >= min) return fg;
  const [h, s, l] = rgbToHsl(...parseHex(fg));
  const goLighter = luminance(bg) < 0.18;
  for (let step = 1; step <= 100; step++) {
    const nl = Math.max(0, Math.min(1, l + (goLighter ? 1 : -1) * step * 0.01));
    const cand = hslToHex(h, s, nl);
    if (contrastRatio(cand, bg) >= min) return cand;
  }
  return goLighter ? "#FFFFFF" : "#000000";
}

/** The UI v2 page background every festival page sits on. */
export const DARK_UI = "#000000";

/** Black or white, whichever reads better on `bg` (text and icons on the accent). */
export function readableOn(bg: string): "#000000" | "#FFFFFF" {
  return contrastRatio(bg, "#000000") >= contrastRatio(bg, "#FFFFFF") ? "#000000" : "#FFFFFF";
}

/**
 * The accent as drawn on the dark UI: unchanged when it already reaches 4.5:1 on black (it is also used
 * for text), otherwise lightened (same hue and saturation) until it does.
 */
export function accentOnDark(accent: string, bg = DARK_UI): string {
  return adjustForeground(accent, bg, 4.5);
}
