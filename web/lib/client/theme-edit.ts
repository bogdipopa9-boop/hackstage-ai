// Theme tab helpers (spec 05): button shape pill / rounded / square <-> theme.button.radius.

import { ThemeSchema, type Theme } from "@/lib/theme/schema";

/**
 * A newly uploaded logo must show up: the festival page and the dashboard prefer `theme.logoUrl`,
 * so a logo change rewrites it. Null when the stored theme does not parse (nothing to update).
 */
export function themeWithLogo(stored: unknown, logoUrl: string): Theme | null {
  const parsed = ThemeSchema.safeParse(stored);
  return parsed.success ? { ...parsed.data, logoUrl } : null;
}

export type ButtonShape = "pill" | "rounded" | "square";

export const SHAPE_RADIUS: Record<ButtonShape, string> = { pill: "999px", rounded: "12px", square: "0px" };

export function buttonShape(radius: string): ButtonShape {
  const value = radius.trim();
  const n = parseFloat(value);
  if (!Number.isFinite(n) || n <= 0) return "square";
  if (value.endsWith("%") || n >= 100) return "pill";
  return "rounded";
}

export function withButtonShape(theme: Theme, shape: ButtonShape): Theme {
  return { ...theme, button: { ...theme.button, radius: SHAPE_RADIUS[shape] } };
}

export const SWATCHES: readonly { key: "background" | "primary" | "text" | "surface"; label: string }[] = [
  { key: "background", label: "Background" },
  { key: "primary", label: "Primary" },
  { key: "text", label: "Text" },
  { key: "surface", label: "Surface" },
];

/** Host of the website for copy like "Built from beach-please.ro". */
export function siteHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
