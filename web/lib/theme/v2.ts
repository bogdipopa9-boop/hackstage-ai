import type { CSSProperties } from "react";
import { accentOnDark, readableOn } from "./contrast";
import { DEFAULT_ACCENT, ThemeSchema, type Theme } from "./schema";

/** Validated theme or null (null renders CrowdCut's default accent). Old full themes parse too. */
export function parseTheme(raw: unknown): Theme | null {
  const r = ThemeSchema.safeParse(raw);
  return r.success ? r.data : null;
}

/**
 * The festival accent as the dark UI draws it: the brand colour (theme.colors.primary), lightened
 * when it is too dark for the black page, plus a black or white foreground for text and icons on it.
 */
export function festivalAccent(theme: Theme | null): { accent: string; onAccent: string } {
  const accent = accentOnDark(theme?.colors.primary ?? DEFAULT_ACCENT);
  return { accent, onAccent: readableOn(accent) };
}

/**
 * The only CSS a festival applies (12 Dec 2026): its accent. Fonts, background, text colours,
 * corners and layout stay CrowdCut's fixed UI v2 values from :root in app/globals.css.
 * --c-primary is the accent (bg-fest-primary / text-fest-primary), --c-on-primary sits on it.
 */
export function festivalVars(theme: Theme | null): Record<string, string> {
  const { accent, onAccent } = festivalAccent(theme);
  return { "--c-primary": accent, "--c-on-primary": onAccent, "--c-accent": accent };
}

export function festivalStyle(theme: Theme | null): CSSProperties {
  return festivalVars(theme) as CSSProperties;
}

/** Logo: the uploaded one (festival.logo_url) always wins, then the one scraped from the site, else null (name in text). */
export function festivalLogo(theme: Theme | null, uploadedLogo?: string | null): string | null {
  return uploadedLogo || theme?.logoUrl || null;
}
