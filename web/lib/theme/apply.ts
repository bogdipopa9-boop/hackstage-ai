import { DEFAULT_THEME, type Theme } from "./schema";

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
