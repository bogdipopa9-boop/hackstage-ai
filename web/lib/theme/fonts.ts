// Unused since 12 Dec 2026: festival pages use CrowdCut's fixed fonts; no per-festival Google Fonts.
/** An old (version 2) theme's fonts. */
type Theme = { fonts: { heading: { family: string; weight: number }; body: { family: string; weight: number } } };

export const FALLBACK_FONTS = [
  "Inter", "Poppins", "Montserrat", "Bebas Neue", "Anton", "Oswald", "Space Grotesk", "Syne",
  "Archivo Black", "Righteous", "Pacifico", "Permanent Marker", "Unbounded", "Rubik", "DM Sans",
  "Playfair Display", "Orbitron", "Monoton",
] as const;

const SERIF = /serif|playfair|georgia|times|garamond|didot|bodoni/i;
const DISPLAY = /display|condensed|impact|bold|black|heavy|poster|compressed/i;
const SCRIPT = /script|hand|brush|marker|pacifico/i;

function nearest(family: string): string {
  const exact = FALLBACK_FONTS.find((f) => f.toLowerCase() === family.toLowerCase());
  if (exact) return exact;
  if (SCRIPT.test(family)) return "Permanent Marker";
  if (DISPLAY.test(family)) return "Anton";
  if (SERIF.test(family) && !/sans/i.test(family)) return "Playfair Display";
  return "Inter";
}

function familyParam(family: string, weight?: number): string {
  const f = encodeURIComponent(family).replace(/%20/g, "+");
  return weight ? `${f}:wght@${weight}` : f;
}

async function onGoogleFonts(family: string, weight: number): Promise<boolean> {
  try {
    const res = await fetch(`https://fonts.googleapis.com/css2?family=${familyParam(family, weight)}`, {
      signal: AbortSignal.timeout(8000),
    });
    return res.status === 200;
  } catch {
    return false;
  }
}

/** Returns a family that is loadable from Google Fonts (the original, or the nearest listed one). */
export async function resolveFont(family: string, weight = 400): Promise<string> {
  if (await onGoogleFonts(family, weight)) return family;
  return nearest(family);
}

/** One Google Fonts stylesheet URL for heading + body. */
export function googleFontsHref(theme: Theme): string {
  const parts = new Map<string, Set<number>>();
  const add = (family: string, weight: number) => {
    if (!parts.has(family)) parts.set(family, new Set());
    parts.get(family)!.add(weight);
  };
  add(theme.fonts.heading.family, theme.fonts.heading.weight);
  add(theme.fonts.body.family, theme.fonts.body.weight);
  const q = [...parts.entries()]
    .map(([f, ws]) => `family=${familyParam(f)}:wght@${[...ws].sort((a, b) => a - b).join(";")}`)
    .join("&");
  return `https://fonts.googleapis.com/css2?${q}&display=swap`;
}
