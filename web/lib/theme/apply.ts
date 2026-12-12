// Unused since 12 Dec 2026: festivals only apply their accent now (lib/theme/v2.ts festivalVars).
// Kept because files are not deleted here. It maps an old (version 2) full theme, typed locally.

type Theme = {
  colors: Record<"background" | "surface" | "primary" | "onPrimary" | "accent" | "text" | "mutedText", string>;
  fonts: {
    heading: { family: string; weight: number; transform: string; letterSpacing: string };
    body: { family: string; weight: number };
  };
  button: { radius: string; paddingX: string; paddingY: string; borderWidth: string; shadow: string };
  cardRadius: string;
  cornerStyle: string;
  surface: string;
};

const DEFAULT_THEME: Theme = {
  colors: {
    background: "#000000",
    surface: "#111111",
    primary: "#FFFFFF",
    onPrimary: "#000000",
    accent: "#FFFFFF",
    text: "#FFFFFF",
    mutedText: "#8A8A8A",
  },
  fonts: {
    heading: { family: "Space Grotesk", weight: 700, transform: "none", letterSpacing: "0em" },
    body: { family: "Space Grotesk", weight: 400 },
  },
  button: { radius: "12px", paddingX: "24px", paddingY: "14px", borderWidth: "0px", shadow: "none" },
  cardRadius: "18px",
  cornerStyle: "squircle",
  surface: "solid",
};

/** CSS variables from spec 06 "Applying the theme". null -> neutral default theme. */
export function themeToCssVars(theme: Theme | null): Record<string, string> {
  const t = theme ?? DEFAULT_THEME;
  const font = (family: string) => `"${family}", system-ui, sans-serif`;
  return {
    "--c-bg": t.colors.background,
    "--c-surface": t.colors.surface,
    "--c-primary": t.colors.primary,
    "--c-on-primary": t.colors.onPrimary,
    "--c-accent": t.colors.accent,
    "--c-text": t.colors.text,
    "--c-muted": t.colors.mutedText,
    "--font-heading": font(t.fonts.heading.family),
    "--font-heading-weight": String(t.fonts.heading.weight),
    "--font-heading-transform": t.fonts.heading.transform,
    "--font-heading-tracking": t.fonts.heading.letterSpacing,
    "--font-body": font(t.fonts.body.family),
    "--font-body-weight": String(t.fonts.body.weight),
    "--btn-radius": t.button.radius,
    "--btn-px": t.button.paddingX,
    "--btn-py": t.button.paddingY,
    "--btn-border": t.button.borderWidth,
    "--btn-shadow": t.button.shadow,
    "--card-radius": t.cardRadius,
    "--corner-style": t.cornerStyle,
    "--surface": t.surface,
  };
}
