// "Building your look" checklist (spec 05 setup). The pipeline only reports theme_status, so the
// rows tick on a timer while generating (never past the last one) and all tick when ready.

import type { Theme } from "@/lib/theme/schema";
import type { ThemeStatus } from "@/lib/types/db";
import { siteHost } from "./theme-edit";

export const SETUP_STEP_COUNT = 5;
/** Timer ticks per checklist row while generating. */
export const TICKS_PER_STEP = 2;

export function setupDone(status: ThemeStatus, ticks: number): number {
  if (status === "ready") return SETUP_STEP_COUNT;
  if (status === "failed") return 0;
  return Math.min(SETUP_STEP_COUNT - 1, Math.floor(Math.max(0, ticks) / TICKS_PER_STEP));
}

export function setupItems(websiteUrl: string, theme: Theme | null): { title: string; detail: string }[] {
  const host = siteHost(websiteUrl);
  return [
    { title: `Reading ${host}`, detail: "Title, photos, styles" },
    {
      title: "Found your logo and hero photo",
      detail: theme ? (theme.logoUrl ? "Logo from your site" : "Using your uploaded logo") : "og:image + header logo",
    },
    {
      title: "Colors",
      detail: theme ? `Primary ${theme.colors.primary} · background ${theme.colors.background}` : "Picking from your site",
    },
    {
      title: "Fonts",
      detail: theme ? `${theme.fonts.heading.family} for titles · ${theme.fonts.body.family} for text` : "Matching your type",
    },
    { title: "Building your festival page", detail: "Logo, upload button, hold to film" },
  ];
}
