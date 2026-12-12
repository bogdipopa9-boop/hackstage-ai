import { z } from "zod";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "expected #RRGGBB hex color");

/** CrowdCut's own accent (the neutral :root --c-primary in app/globals.css). Used when a site gives no colour. */
export const DEFAULT_ACCENT = "#FFFFFF";

/** Where the brand colour came from (shown on the dashboard; "manual" = the organizer picked it). */
export const COLOR_SOURCES = ["theme-color", "css-var", "branding", "css", "llm", "default", "manual"] as const;
export type ColorSource = (typeof COLOR_SOURCES)[number];

/**
 * Festival branding (12 Dec 2026): ONLY the logo and ONE brand colour. Everything else on a festival
 * page (fonts, dark background, layout, corners) is CrowdCut's fixed UI v2 design.
 *
 * The accent is `colors.primary` (it always fed --c-primary, the UI v2 accent). It is stored as the
 * raw brand colour; lib/theme/v2.ts makes it readable on the dark UI when it renders.
 *
 * Backward compatible: rows written before 12 Dec hold a full version 2 theme (fonts, button,
 * background/surface/text colours, hero image, copy...). They still parse: z.object drops the extra
 * keys, so only colors.primary and logoUrl are read and the rest is ignored. New rows are version 3.
 */
export const ThemeSchema = z.object({
  version: z.number().int().optional(),
  colors: z.object({ primary: hex }),
  /** Logo scraped from the website. An uploaded logo (festival.logo_path) always wins over it. */
  logoUrl: z.string().optional(),
  colorSource: z.enum(COLOR_SOURCES).optional(),
});

export type Theme = z.infer<typeof ThemeSchema>;

export const DEFAULT_THEME: Theme = {
  version: 3,
  colors: { primary: DEFAULT_ACCENT },
  colorSource: "default",
};
