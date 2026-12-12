// V2Capture logo box: Beach, Please! (a tall mark) is drawn inside 248 x 191 px; wordmarks (Untold 200 x 32,
// Electric Castle 226 x 26) sit around 214 px wide. Same rule for any festival's logo.

export const LOGO_BOX = { width: 248, height: 191 } as const;
/** Width for wide wordmarks (aspect ratio at or above WIDE_ASPECT). */
export const WORDMARK_WIDTH = 214;
export const WIDE_ASPECT = 3;

/** Rendered size for a logo of the given natural aspect ratio (width / height). */
export function logoSize(aspect: number): { width: number; height: number } {
  if (!Number.isFinite(aspect) || aspect <= 0) return { ...LOGO_BOX };
  if (aspect >= WIDE_ASPECT) {
    const width = Math.min(WORDMARK_WIDTH, LOGO_BOX.height * aspect);
    return { width: round(width), height: round(width / aspect) };
  }
  // Anything else gets the whole box and is drawn with object-fit: contain (SVGs sized in % can
  // report a made-up 300 x 150, so their own aspect ratio is left to the browser).
  return { ...LOGO_BOX };
}

const round = (n: number) => Math.round(n * 10) / 10;
