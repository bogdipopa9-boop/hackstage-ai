import { contrast, distance, ensureContrast, mix, normHex, readableOn, saturation, luminance } from "../color.js";
import type { BrandKitCore, CtaCandidate, RawSignals } from "../types.js";

/**
 * Rules-only normalizer. No API key, no network, deterministic.
 * Good enough on its own for sites with clear CSS, and used as the draft that
 * Claude corrects when a key is available.
 */
export function heuristicKit(raw: RawSignals, name?: string): BrandKitCore {
  const notes: string[] = [];
  const bgList = raw.backgroundColors.map((c) => c.hex);
  // Most painted color (above-the-fold weighted), which includes the page canvas.
  const background = bgList[0] ?? normHex(raw.bodyBackground) ?? "#000000";
  const dark = luminance(background) < 0.2;

  // Primary: the best-scoring filled CTA, else the most saturated sizeable color.
  const cta = pickCta(raw.ctas, background);
  const firecrawl = (raw.firecrawlBranding ?? {}) as { colors?: Record<string, string> };
  const fcPrimary = normHex(firecrawl.colors?.primary);
  // Brand colors = saturated colors actually painted on the page, most used first.
  // CSS variables come last, and framework defaults (Bootstrap --bs-*, Tailwind --tw-*) are ignored.
  const used = new Map<string, number>();
  for (const c of [...raw.backgroundColors, ...raw.textColors]) used.set(c.hex, (used.get(c.hex) ?? 0) + c.weight);
  const fromVars = Object.entries(raw.cssVariables)
    .filter(([k]) => !/^--(bs|tw|wp--preset|swiper|plyr)-/.test(k))
    .map(([, v]) => normHex(v))
    .filter((x): x is string => !!x);
  const vivid = uniq([...[...used.entries()].sort((a, b) => b[1] - a[1]).map(([h]) => h), ...fromVars])
    .filter((h) => saturation(h) > 0.35 && distance(h, background) > 40);

  const ctaBg = normHex(cta?.background);
  const ctaIsColorful = !!ctaBg && saturation(ctaBg) > 0.35;
  const primary =
    (ctaIsColorful ? ctaBg : null) ?? fcPrimary ?? vivid[0] ?? ctaBg ?? normHex(raw.themeColor) ?? readableOn(background);
  if (!cta) notes.push("No filled CTA found; primary picked from the palette.");
  else if (!ctaIsColorful && primary !== ctaBg) notes.push(`Main button is neutral (${ctaBg ?? "transparent"}); primary is the page's most used brand color.`);
  const accent =
    vivid.find((h) => distance(h, primary) > 60) ?? normHex(firecrawl.colors?.accent) ?? mix(primary, readableOn(background), 0.35);
  const onPrimary = ensureContrast(primary === ctaBg ? (normHex(cta?.color) ?? readableOn(primary)) : readableOn(primary), primary);

  const rawText = normHex(raw.bodyColor) ?? raw.textColors.find((c) => contrast(c.hex, background) > 3)?.hex;
  const text = ensureContrast(rawText ?? readableOn(background), background);
  const mutedText = ensureContrast(mix(text, background, 0.35), background, 3);
  const surface =
    bgList.find((h) => h !== background && distance(h, background) < 60 && distance(h, background) > 3) ??
    mix(background, readableOn(background), dark ? 0.08 : 0.04);

  // Fonts
  const h1 = raw.textStyles.find((s) => s.selector === "h1") ?? raw.textStyles.find((s) => /^h[23]$/.test(s.selector));
  const body = raw.textStyles.find((s) => s.selector === "p") ?? raw.textStyles.find((s) => s.selector === "body");
  const headingFamily = family(h1?.fontFamily) ?? raw.fontUsage[0]?.family ?? "Inter";
  const bodyFamily = family(body?.fontFamily) ?? raw.fontUsage[0]?.family ?? headingFamily;
  if (!h1) notes.push("No visible heading; heading font guessed from most used font.");

  // Shape: from the main CTA, else from any button on the page (even icon buttons share the site's corner style).
  const shape = cta ?? raw.ctas[0];
  const radius = shape?.borderRadius ?? "8px";
  const kit: BrandKitCore = {
    name: name ?? cleanTitle(raw.title) ?? hostName(raw.url),
    colorScheme: dark ? "dark" : "light",
    colors: {
      background,
      surface,
      text,
      mutedText,
      primary,
      onPrimary,
      accent,
      palette: uniq([primary, accent, ...vivid, background, text]).slice(0, 8),
    },
    fonts: {
      heading: {
        family: headingFamily,
        weight: Number(h1?.fontWeight) || 700,
        transform: (h1?.textTransform as any) ?? "none",
        letterSpacing: h1?.letterSpacing === "normal" || !h1 ? "0px" : h1.letterSpacing,
        googleFont: googleOrClosest(headingFamily),
      },
      body: {
        family: bodyFamily,
        weight: Number(body?.fontWeight) || 400,
        transform: "none",
        letterSpacing: "0px",
        googleFont: googleOrClosest(bodyFamily),
      },
    },
    button: {
      radius: pxRadius(radius, shape?.height),
      paddingX: cta?.paddingX ?? "24px",
      paddingY: cta?.paddingY ?? "12px",
      borderWidth: cta?.border.split(" ")[0] ?? "0px",
      shadow: cta?.boxShadow && cta.boxShadow !== "none" ? cta.boxShadow : "none",
      style: !cta ? "filled" : cta.background === "transparent" ? (parseFloat(cta.border) > 0 ? "outline" : "ghost") : "filled",
    },
    cardRadius: pxRadius(radius, shape?.height) === "999px" ? "20px" : pxRadius(radius, shape?.height),
    vibe: [],
    tagline: (raw.description ?? "").slice(0, 60),
    confidence: {
      colors: cta && raw.method === "playwright" ? "high" : raw.ok ? "medium" : "low",
      fonts: raw.method === "uploads" ? "low" : h1 ? "high" : "medium",
      button: cta ? "high" : "low",
    },
    notes: notes.join(" "),
  };
  return kit;
}

function pickCta(ctas: CtaCandidate[], background: string): CtaCandidate | undefined {
  // Ignore icon buttons (slider arrows, burger menus) and prefer colorful filled buttons.
  const real = ctas.filter((c) => c.text.replace(/[^\p{L}\p{N}]/gu, "").length >= 2);
  const filled = real.filter((c) => c.background !== "transparent" && distance(c.background, background) > 30);
  return filled.find((c) => saturation(c.background) > 0.35) ?? filled[0] ?? real[0];
}

/** Pills are often written as 50px/100px on a 48px button: call them 999px. */
function pxRadius(r: string, height?: number): string {
  const v = parseFloat(r);
  if (!isFinite(v)) return "0px";
  if (height && v >= height / 2 - 1) return "999px";
  return `${Math.round(v)}px`;
}

function family(stack?: string): string | undefined {
  if (!stack) return undefined;
  const f = stack.split(",")[0].trim().replace(/^["']|["']$/g, "");
  return /^(serif|sans-serif|system-ui|-apple-system|monospace)$/i.test(f) ? undefined : f;
}

function cleanTitle(t?: string) {
  if (!t) return undefined;
  return t.split(/\s[|\-–—•:]\s/)[0].trim() || undefined;
}
function hostName(u: string) {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
}
function uniq<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}

// A short list of Google families that festival sites tend to use. Claude does
// this properly when available; this is the offline best effort.
const GOOGLE = [
  "Inter", "Poppins", "Montserrat", "Roboto", "Open Sans", "Lato", "Oswald", "Bebas Neue", "Anton", "Archivo",
  "Archivo Black", "Space Grotesk", "Syne", "Unbounded", "Rubik", "DM Sans", "Manrope", "Work Sans", "Raleway",
  "Playfair Display", "Orbitron", "Righteous", "Barlow", "Barlow Condensed", "Geist", "Geist Mono", "Outfit",
  "Plus Jakarta Sans", "Sora", "Chakra Petch", "Kanit", "Teko", "Big Shoulders Display", "Familjen Grotesk",
];
function googleOrClosest(f: string): string {
  const hit = GOOGLE.find((g) => g.toLowerCase() === f.toLowerCase());
  if (hit) return hit;
  if (/grotesk|neue|helvetica|arial|sf pro|suisse|aeonik|graphik|circular/i.test(f)) return "Inter";
  if (/condensed|compressed|narrow|gothic/i.test(f)) return "Oswald";
  if (/mono/i.test(f)) return "Geist Mono";
  if (/serif|garamond|times|didot/i.test(f)) return "Playfair Display";
  return "Inter";
}
