import type { CSSProperties } from "react";
import { themeToCssVars } from "./apply";
import { ThemeSchema, type Theme } from "./schema";

/** Same stack as the neutral :root default (next/font Space Grotesk). */
const NEUTRAL_FONT = "var(--font-space-grotesk), system-ui, sans-serif";

/** Validated theme or null (null renders the neutral default theme). */
export function parseTheme(raw: unknown): Theme | null {
  const r = ThemeSchema.safeParse(raw);
  return r.success ? r.data : null;
}

/** UI v2 corner rule: a 0 px site button means square corners, anything else rounded. */
export function isSquareTheme(theme: Theme | null): boolean {
  if (!theme) return false;
  return parseFloat(theme.button.radius) === 0;
}

/**
 * Spec 06 CSS variables plus the UI v2 extras (Global Constraint 6):
 * --v2-radius (+ button, tiles: 0 | 20px), --v2-pill (pills, buttons: 0 | 999px),
 * --v2-round (round icon buttons: 0 | 50%). Accent = --c-primary.
 */
export function festivalVars(theme: Theme | null): Record<string, string> {
  const vars = themeToCssVars(theme);
  if (!theme) {
    vars["--font-heading"] = NEUTRAL_FONT;
    vars["--font-body"] = NEUTRAL_FONT;
  }
  const square = isSquareTheme(theme);
  vars["--v2-radius"] = square ? "0px" : "20px";
  vars["--v2-pill"] = square ? "0px" : "999px";
  vars["--v2-round"] = square ? "0px" : "50%";
  return vars;
}

export function festivalStyle(theme: Theme | null): CSSProperties {
  return festivalVars(theme) as CSSProperties;
}

/** Logo per Global Constraint 6: theme.logoUrl, else the uploaded logo, else null (name in heading font). */
export function festivalLogo(theme: Theme | null, uploadedLogo?: string | null): string | null {
  return theme?.logoUrl || uploadedLogo || null;
}
