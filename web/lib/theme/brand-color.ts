// Deterministic brand colour picking (12 Dec 2026): one colour from a festival website, no LLM.
// Order: <meta name="theme-color">, then brand-named CSS custom properties (--brand, --primary,
// --accent...), then the scraper's branding colours, then the most used saturated colour in the CSS.
// lib/theme/run.ts asks the LLM only when all of these come back empty.

import * as cheerio from "cheerio";
import { rgbToHsl, toHex } from "./contrast";
import type { ColorSource } from "./schema";

export type PickedColor = { hex: string; from: Exclude<ColorSource, "llm" | "default" | "manual"> };

/**
 * Framework defaults that sit in a site's CSS whether the site uses them or not (Bootstrap 4/5
 * primary, WordPress admin blue, Swiper's --swiper-theme-color / iOS blue, Elementor's untouched
 * global primary and accent). Never a festival's brand colour.
 */
const FRAMEWORK_DEFAULTS = new Set([
  "#0D6EFD",
  "#007BFF",
  "#007CBA",
  "#3858E9",
  "#0073AA",
  "#2271B1",
  "#007AFF",
  "#6EC1E4",
  "#61CE70",
]);

const NAMED: Record<string, string> = {
  red: "#FF0000",
  lime: "#00FF00",
  blue: "#0000FF",
  yellow: "#FFFF00",
  magenta: "#FF00FF",
  fuchsia: "#FF00FF",
  cyan: "#00FFFF",
  aqua: "#00FFFF",
  orange: "#FFA500",
  purple: "#800080",
  green: "#008000",
  pink: "#FFC0CB",
  gold: "#FFD700",
  crimson: "#DC143C",
  teal: "#008080",
  navy: "#000080",
};

function channel(v: string): number | null {
  const s = v.trim();
  if (s.endsWith("%")) {
    const n = parseFloat(s);
    return Number.isFinite(n) ? (n / 100) * 255 : null;
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

function hslHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return toHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/** A CSS colour value (#rgb, #rgba, #rrggbb, #rrggbbaa, rgb()/rgba(), hsl()/hsla(), a few names) as #RRGGBB, else null. */
export function parseCssColor(value: string): string | null {
  const v = value.trim().toLowerCase().replace(/\s*!important$/, "");
  const hex = /^#([0-9a-f]{3,8})$/.exec(v)?.[1];
  if (hex) {
    if (hex.length === 3 || hex.length === 4) return toHex(...([0, 1, 2].map((i) => parseInt(hex[i] + hex[i], 16)) as [number, number, number]));
    if (hex.length === 6 || hex.length === 8) return toHex(...([0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]));
    return null;
  }
  const fn = /^(rgba?|hsla?)\(\s*([^)]*)\)$/.exec(v);
  if (fn) {
    const parts = fn[2].split(/[\s,/]+/).filter(Boolean);
    if (parts.length < 3) return null;
    if (fn[1].startsWith("rgb")) {
      const [r, g, b] = parts.slice(0, 3).map(channel);
      if (r === null || g === null || b === null) return null;
      return toHex(r, g, b);
    }
    const h = parseFloat(parts[0]);
    const s = parseFloat(parts[1]) / 100;
    const l = parseFloat(parts[2]) / 100;
    if (![h, s, l].every(Number.isFinite)) return null;
    return hslHex(((h % 360) + 360) % 360, Math.min(1, Math.max(0, s)), Math.min(1, Math.max(0, l)));
  }
  return NAMED[v] ?? null;
}

/**
 * True for a colour that can be a brand accent: saturated enough and neither near black nor near
 * white (theme-color is often #FFFFFF or #000000, which only paints the browser bar).
 */
export function isBrandColor(hex: string): boolean {
  if (FRAMEWORK_DEFAULTS.has(hex.toUpperCase())) return false;
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [, s, l] = rgbToHsl(r, g, b);
  return s >= 0.3 && l >= 0.15 && l <= 0.9;
}

function brand(value: string | undefined | null): string | null {
  if (!value) return null;
  const hex = parseCssColor(value);
  return hex && isBrandColor(hex) ? hex : null;
}

/** <meta name="theme-color">: the first brand-like one (light-scheme and unscoped tags before dark ones). */
export function themeColorFromHtml(html: string): string | null {
  const $ = cheerio.load(html);
  const metas = $('meta[name="theme-color" i]')
    .toArray()
    .map((el) => ({ content: $(el).attr("content") ?? "", media: $(el).attr("media") ?? "" }));
  metas.sort((a, b) => Number(/dark/i.test(a.media)) - Number(/dark/i.test(b.media)));
  for (const m of metas) {
    const hex = brand(m.content);
    if (hex) return hex;
  }
  return null;
}

/** All the CSS a page carries inline: <style> blocks and style="" attributes. */
export function inlineCss(html: string): string {
  const $ = cheerio.load(html);
  const blocks = $("style")
    .toArray()
    .map((el) => $(el).text());
  const attrs = $("[style]")
    .toArray()
    .map((el) => `x{${$(el).attr("style")}}`);
  return [...blocks, ...attrs].join("\n");
}

/** Brand-named custom properties, best name first. Text/background/border tokens are not accents. */
const VAR_RANKS: readonly RegExp[] = [/brand/, /primary/, /accent/, /(^|-)(main|theme|highlight|key)(-|$)/];
const VAR_SKIP = /text|foreground|(^|-)fg(-|$)|(^|-)on-|contrast|border|shadow|(^|-)bg(-|$)|background|wp-admin|(^|-)bs-/;
/**
 * Custom properties of third-party widgets (sliders, players, toasts, date pickers): their
 * "theme-color" / "primary" is the library's default, not the site's.
 */
const VAR_VENDOR = /^(swiper|plyr|toastify|tippy|splide|glide|fancybox|slick|owl|select2|flatpickr|rdp|react-|vjs|mejs|cookie|cky|cc-|osano|onetrust|ot-)/;
/** Shade and state variants (--primary-light, --brand-hover, --accent-200): the plain token comes first. */
const VAR_VARIANT = /(^|-)(light|lighter|dark|darker|hover|active|focus|disabled|soft|subtle|muted|pale|tint|shade|alpha|rgb|transparent|\d{2,3})(-|$)/;

/** The value of the best brand-named CSS custom property, resolving one level of var(--x). */
export function cssVarColor(css: string): string | null {
  const vars = new Map<string, string>();
  for (const m of css.matchAll(/--([a-z0-9_-]+)\s*:\s*([^;}]+)/gi)) {
    const name = m[1].toLowerCase();
    if (!vars.has(name)) vars.set(name, m[2].trim());
  }
  const resolve = (value: string): string => {
    const ref = /^var\(\s*--([a-z0-9_-]+)\s*(?:,[^)]*)?\)$/i.exec(value)?.[1];
    return ref ? (vars.get(ref.toLowerCase()) ?? value) : value;
  };
  for (const rank of VAR_RANKS) {
    const names = [...vars.keys()].filter((n) => rank.test(n) && !VAR_SKIP.test(n) && !VAR_VENDOR.test(n));
    // Stable sort: plain tokens before their shade/state variants, otherwise in source order.
    names.sort((a, b) => Number(VAR_VARIANT.test(a)) - Number(VAR_VARIANT.test(b)));
    for (const name of names) {
      const hex = brand(resolve(vars.get(name)!));
      if (hex) return hex;
    }
  }
  return null;
}

const COLOR_LITERAL = /#[0-9a-f]{8}\b|#[0-9a-f]{6}\b|#[0-9a-f]{3,4}\b|(?:rgba?|hsla?)\([^)]*\)/gi;

/**
 * WordPress prints its core palette, gradients and duotone filters into every page as
 * --wp--preset--* custom properties, used or not. Their colours repeat a lot (each gradient lists two)
 * and would outvote the site's own. Theme-defined preset colours (other slugs) are kept.
 */
const WP_CORE_PRESETS =
  /--wp--preset--(?:gradient|duotone)--[a-z0-9-]+\s*:[^;}]*|--wp--preset--color--(?:black|white|cyan-bluish-gray|pale-pink|vivid-red|luminous-vivid-orange|luminous-vivid-amber|light-green-cyan|vivid-green-cyan|pale-cyan-blue|vivid-cyan-blue|vivid-purple)\s*:[^;}]*/gi;

/**
 * The brand-like colour used most often in the CSS (ties: the first one seen). A colour used only once
 * (a spinner on a "coming soon" page, a single link hover) is not evidence of a brand: null then.
 */
export function mostUsedCssColor(css: string): string | null {
  const counts = new Map<string, number>();
  for (const m of css.replace(WP_CORE_PRESETS, "").matchAll(COLOR_LITERAL)) {
    const hex = brand(m[0]);
    if (hex) counts.set(hex, (counts.get(hex) ?? 0) + 1);
  }
  let best: string | null = null;
  let max = 1;
  for (const [hex, n] of counts) {
    if (n > max) {
      best = hex;
      max = n;
    }
  }
  return best;
}

/** Firecrawl `branding.colors`: primary, then accent. */
export function brandingColor(branding: unknown): string | null {
  const colors = (branding as { colors?: Record<string, unknown> } | undefined)?.colors;
  if (!colors) return null;
  for (const key of ["primary", "accent"]) {
    const v = colors[key];
    const hex = typeof v === "string" ? brand(v) : null;
    if (hex) return hex;
  }
  return null;
}

/**
 * The one brand colour, from the cheapest, most explicit signal down. `css` is every stylesheet the
 * page uses (inline plus fetched); null when nothing brand-like is found.
 */
export function pickBrandColor(input: { html?: string; css?: string; branding?: unknown }): PickedColor | null {
  const html = input.html ?? "";
  const css = [input.html ? inlineCss(html) : "", input.css ?? ""].join("\n");
  const meta = html ? themeColorFromHtml(html) : null;
  if (meta) return { hex: meta, from: "theme-color" };
  const fromVar = cssVarColor(css);
  if (fromVar) return { hex: fromVar, from: "css-var" };
  const fromBranding = brandingColor(input.branding);
  if (fromBranding) return { hex: fromBranding, from: "branding" };
  const used = mostUsedCssColor(css);
  if (used) return { hex: used, from: "css" };
  return null;
}
