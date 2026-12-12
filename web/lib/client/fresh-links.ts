"use client";

// Signed Storage links (outputs, inbox media) live 1 h. A dashboard left open longer would hand out
// dead links (Download MP4 opens a Supabase error page), so lists reload before that happens.

import { useEffect, type RefObject } from "react";

/** Reload signed links older than this (they expire at 60 min). */
export const LINK_REFRESH_MS = 50 * 60 * 1000;
const CHECK_MS = 60 * 1000;

/** True when links loaded at `loadedAt` (ms, 0 = never) are due for a reload at `now`. */
export function linksStale(loadedAt: number, now: number, maxAgeMs = LINK_REFRESH_MS): boolean {
  return loadedAt > 0 && now - loadedAt >= maxAgeMs;
}

/**
 * Calls `refresh` when the page is visible and the links are stale: checked when the tab becomes
 * visible again and once a minute (timers are throttled in background tabs and stop during sleep).
 */
export function useRefreshWhenStale(loadedAt: RefObject<number>, refresh: () => void, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    const check = () => {
      if (document.visibilityState === "visible" && linksStale(loadedAt.current, Date.now())) refresh();
    };
    const t = window.setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", check);
    };
  }, [loadedAt, refresh, enabled]);
}
