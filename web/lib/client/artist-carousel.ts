// Geometry of the artist picker carousel (components/festival/ArtistCarousel.tsx), kept pure so it
// can be tested. Cards sit at a fixed step (card width + gap) with half-a-screen spacers at both
// ends, so card i is centred exactly when scrollLeft = i * step.

/** Space between cards, px (Tailwind gap-3). */
export const CARD_GAP = 12;

/** Card width: 250 px on a 390 px phone, smaller on narrow or short screens. Height = width × 1.36. */
export const CARD_WIDTH_CSS = "max(150px, min(250px, 64vw, calc((100dvh - 370px) / 1.36)))";
export const CARD_RATIO = 1.36;

/** Signed distance of card i from the centre, in cards (0 = centred, 1 = right neighbour). */
export function cardOffset(i: number, scrollLeft: number, step: number): number {
  return step > 0 ? i - scrollLeft / step : i;
}

/** Index of the centred card. */
export function centeredIndex(scrollLeft: number, step: number, count: number): number {
  if (count <= 0 || step <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(scrollLeft / step)));
}

export type CardLook = {
  scale: number;
  /** Toward the centre (px), so the neighbours peek in further. */
  translateX: number;
  blur: number;
  brightness: number;
  opacity: number;
  /** Opacity of the accent outline (only the centred card). */
  ring: number;
};

/**
 * How a card looks at offset p (continuous): sharp and full size at the centre, smaller, blurred
 * and dimmed toward the sides. Clamped at two cards away.
 */
export function cardLook(p: number, cardWidth: number): CardLook {
  const a = Math.min(2, Math.abs(p));
  const near = Math.min(1, a);
  const far = Math.max(0, a - 1);
  const scale = 1 - 0.16 * near - 0.06 * far;
  const pull = 0.11 * cardWidth * Math.min(1.5, a);
  return {
    scale: round(scale),
    translateX: round(p === 0 ? 0 : -Math.sign(p) * pull),
    blur: round(6 * near + 2 * far),
    brightness: round(1 - 0.5 * near - 0.15 * far),
    opacity: round(1 - 0.35 * far),
    ring: round(Math.max(0, 1 - a * 3)),
  };
}

const round = (n: number) => Math.round(n * 1000) / 1000 + 0;

export function lookTransform(l: CardLook): string {
  return `translate3d(${l.translateX}px,0,0) scale(${l.scale})`;
}

export function lookFilter(l: CardLook): string {
  return l.blur < 0.05 && l.brightness > 0.995 ? "none" : `blur(${l.blur}px) brightness(${l.brightness})`;
}

/** Next index for a key on the listbox, or null when the key isn't ours. */
export function keyTarget(key: string, index: number, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return Math.min(count - 1, index + 1);
    case "ArrowLeft":
    case "ArrowUp":
      return Math.max(0, index - 1);
    case "Home":
      return 0;
    case "End":
      return count - 1;
    case "PageDown":
      return Math.min(count - 1, index + 5);
    case "PageUp":
      return Math.max(0, index - 5);
    default:
      return null;
  }
}
