// Theme tab helpers (12 Dec 2026): branding is the logo + one accent colour (theme.colors.primary).

import { DEFAULT_THEME, ThemeSchema, type Theme } from "@/lib/theme/schema";
import { parseCssColor } from "@/lib/theme/brand-color";

/** The stored theme with the organizer's own colour (keeps the scraped logo). Null for a bad colour. */
export function themeWithColor(stored: unknown, color: string): Theme | null {
  const hex = parseCssColor(color);
  if (!hex) return null;
  const parsed = ThemeSchema.safeParse(stored);
  const base = parsed.success ? parsed.data : DEFAULT_THEME;
  return { ...base, version: 3, colors: { primary: hex }, colorSource: "manual" };
}

/** Dashboard copy for where the colour came from. */
export function colorSourceLabel(theme: Theme | null, host: string): string {
  switch (theme?.colorSource) {
    case "theme-color":
    case "css-var":
    case "branding":
    case "css":
      return `From ${host}`;
    case "llm":
      return `Picked from ${host}'s look`;
    case "manual":
      return "Your colour";
    case "default":
      return `No colour found on ${host}: CrowdCut's default`;
    default:
      return theme ? `From ${host}` : "CrowdCut's default";
  }
}

/** Host of the website for copy like "Built from beach-please.ro". */
export function siteHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
