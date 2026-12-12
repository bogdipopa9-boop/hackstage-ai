import { googleFontsHref } from "@/lib/theme/fonts";
import type { Theme } from "@/lib/theme/schema";

/** Google Fonts stylesheet for the theme's heading + body families (React hoists it into <head>). */
export function FestivalFonts({ theme }: { theme: Theme | null }) {
  if (!theme) return null;
  return <link rel="stylesheet" href={googleFontsHref(theme)} precedence="default" />;
}
