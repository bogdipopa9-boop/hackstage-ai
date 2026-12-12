// "Building your look" checklist (spec 05 setup). The pipeline only reports theme_status, so the
// rows tick on a timer while generating (never past the last one) and all tick when ready.

import type { Theme } from "@/lib/theme/schema";
import type { ThemeStatus } from "@/lib/types/db";
import { siteHost } from "./theme-edit";

export const SETUP_STEP_COUNT = 4;
/** Timer ticks per checklist row while generating. */
export const TICKS_PER_STEP = 2;
/** One checklist timer tick. */
export const TICK_MS = 1200;
/** `none` this long means the build never started (offer "Build my look"). */
export const NOT_STARTED_MS = 14_400;
/**
 * `generating` this long means the run most likely died (e.g. the serverless function hit its time
 * limit before it could write `failed`): offer "Try again" instead of spinning forever.
 */
export const GENERATING_STUCK_MS = 90_000;

/** True when the setup screen should offer to (re)start the build. */
export function setupStuck(status: ThemeStatus, ticks: number): boolean {
  const elapsed = Math.max(0, ticks) * TICK_MS;
  if (status === "none") return elapsed >= NOT_STARTED_MS;
  if (status === "generating") return elapsed >= GENERATING_STUCK_MS;
  return false;
}

export function setupDone(status: ThemeStatus, ticks: number): number {
  if (status === "ready") return SETUP_STEP_COUNT;
  if (status === "failed") return 0;
  return Math.min(SETUP_STEP_COUNT - 1, Math.floor(Math.max(0, ticks) / TICKS_PER_STEP));
}

export function setupItems(websiteUrl: string, theme: Theme | null, uploadedLogo?: string | null): { title: string; detail: string }[] {
  const host = siteHost(websiteUrl);
  const logo = uploadedLogo ? "Using your uploaded logo" : theme?.logoUrl ? `Logo from ${host}` : "No logo found: your name is shown";
  return [
    { title: `Reading ${host}`, detail: "Logo and brand colour" },
    { title: "Your logo", detail: theme ? logo : "Header logo, app icon" },
    { title: "Your colour", detail: theme ? `Accent ${theme.colors.primary}` : "Picking from your site" },
    { title: "Building your festival page", detail: "Camera, your logo, your colour" },
  ];
}
