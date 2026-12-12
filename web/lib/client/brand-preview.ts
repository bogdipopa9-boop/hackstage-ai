// Create listing "FROM YOUR WEBSITE" preview (12 Dec 2026): what POST /api/org/brand-preview found on
// the organizer's site (logo + one brand colour), before the festival exists. Pure helpers, used by
// the route (response shape) and the form (when to ask, status copy, the phone preview's theme).

import type { PickedColor } from "@/lib/theme/brand-color";
import type { SiteSignals } from "@/lib/theme/extract";
import { DEFAULT_ACCENT, type Theme } from "@/lib/theme/schema";
import { normalizeWebsite } from "@/lib/validation/website";
import { siteHost } from "./theme-edit";

/** POST /api/org/brand-preview response. `color` is the raw brand hex (not lightened for black). */
export type BrandPreview = {
  ok: boolean;
  host: string;
  logoUrl: string | null;
  color: string | null;
  colorSource: PickedColor["from"] | null;
  title: string | null;
};

/** The route's answer from extractSite's signals. */
export function brandPreviewResult(signals: SiteSignals): BrandPreview {
  return {
    ok: signals.ok,
    host: siteHost(signals.url),
    logoUrl: signals.logoUrl ?? null,
    color: signals.color?.hex ?? null,
    colorSource: signals.color?.from ?? null,
    title: signals.title ?? null,
  };
}

/**
 * The URL worth previewing for what is typed in the website field, else null. Stricter than the
 * form's validation (a 2+ letter top-level domain) so half-typed hosts like "beach-please.r" or
 * "beach" don't send a request on every pause.
 */
export function previewWebsite(raw: string): string | null {
  const url = normalizeWebsite(raw);
  if (!url) return null;
  const host = new URL(url).hostname;
  return /\.[a-z]{2,}$/i.test(host) ? url : null;
}

/** Theme for the phone preview: the found colour (else CrowdCut's default) and the found logo. Null when nothing was found. */
export function previewTheme(preview: BrandPreview | null): Theme | null {
  if (!preview || (!preview.color && !preview.logoUrl)) return null;
  return {
    version: 3,
    colors: { primary: preview.color ?? DEFAULT_ACCENT },
    ...(preview.logoUrl ? { logoUrl: preview.logoUrl } : {}),
    ...(preview.colorSource ? { colorSource: preview.colorSource } : { colorSource: "default" as const }),
  };
}

export type PreviewState =
  | { kind: "idle" }
  | { kind: "loading"; host: string }
  | { kind: "done"; preview: BrandPreview }
  | { kind: "error"; host: string };

/** Status line above the preview. */
export function previewStatus(state: PreviewState): string {
  switch (state.kind) {
    case "idle":
      return "Add your website to see your logo and colour here.";
    case "loading":
      return `Reading ${state.host}…`;
    case "error":
      return `Couldn't read ${state.host}. You can pick a colour and upload a logo after creating.`;
    case "done": {
      const { ok, host, logoUrl, color } = state.preview;
      if (!ok && !logoUrl && !color) return `Couldn't read ${host}. You can pick a colour and upload a logo after creating.`;
      if (logoUrl && color) return "Found your logo and colour";
      if (color) return "Found your colour. No logo on the site: upload one or fans see your name.";
      if (logoUrl) return "Found your logo. No brand colour on the site: you can pick one after creating.";
      return `No logo or colour found on ${host}. You can pick a colour and upload a logo after creating.`;
    }
  }
}

/**
 * What the form's Logo slot shows before anything is uploaded: a hint while the site is read, or
 * the logo found on it (with its source and the way back to it after an upload). Null: the slot
 * stays empty ("Add your logo").
 */
export type LogoSlotHint =
  | { kind: "loading"; text: string }
  | { kind: "found"; url: string; caption: string; useLabel: string };

export function logoSlotHint(state: PreviewState): LogoSlotHint | null {
  if (state.kind === "loading") return { kind: "loading", text: `Looking on ${state.host}…` };
  if (state.kind !== "done" || !state.preview.logoUrl) return null;
  const { host, logoUrl } = state.preview;
  return { kind: "found", url: logoUrl, caption: `From ${host}`, useLabel: `Use the one from ${host}` };
}
