"use client";

import { useCallback, useEffect, useState } from "react";
import type { OwnFestival } from "@/lib/data/festivals";
import type { Theme } from "@/lib/theme/schema";
import type { ThemeStatus } from "@/lib/types/db";
import { api, errorText } from "./api";

export const POLL_MS = 3000;

/** The caller's festival (unpublished included) from GET /api/org/festivals. */
export async function fetchOwnFestival(id: string): Promise<OwnFestival | null> {
  const list = await api<OwnFestival[]>("/api/org/festivals");
  return list.find((f) => f.id === id) ?? null;
}

export async function patchFestival(id: string, body: Record<string, unknown>): Promise<void> {
  await api(`/api/festivals/${id}`, { method: "PATCH", body });
}

/** Settings → Delete festival (added 12 Dec): removes the festival, its clips, videos and files. */
export async function deleteFestival(id: string): Promise<{ deleted: true; clips: number; videos: number }> {
  return api(`/api/festivals/${id}`, { method: "DELETE" });
}

/**
 * Own festival state for the setup screen and the dashboard: polls every 3 s while the theme is in
 * one of `pollWhile` (default: generating), and (re)fetches the logo and colour from the website (optional hint for the LLM colour fallback).
 */
export function useOwnFestival(initial: OwnFestival, pollWhile: readonly ThemeStatus[] = ["generating"]) {
  const [festival, setFestival] = useState(initial);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const id = initial.id;
  const polling = pollWhile.includes(festival.theme_status);

  const refresh = useCallback(async () => {
    const next = await fetchOwnFestival(id);
    if (next) setFestival(next);
    return next;
  }, [id]);

  useEffect(() => {
    if (!polling) return;
    const t = setInterval(() => {
      refresh().catch(() => {
        // keep polling
      });
    }, POLL_MS);
    return () => clearInterval(t);
  }, [polling, refresh]);

  /** POST /theme/generate (runs the whole pipeline; polling keeps the screen honest meanwhile). */
  const regenerate = useCallback(
    async (hint?: string) => {
      setGenerateError(null);
      setFestival((f) => ({ ...f, theme_status: "generating" }));
      try {
        const res = await api<{ theme_status: ThemeStatus; theme: Theme | null }>(`/api/festivals/${id}/theme/generate`, {
          method: "POST",
          body: hint?.trim() ? { hint: hint.trim() } : {},
        });
        setFestival((f) => ({ ...f, theme_status: res.theme_status, theme: res.theme ?? f.theme }));
      } catch (err) {
        setGenerateError(errorText(err, "Couldn't re-fetch from your website. Try again."));
        await refresh().catch(() => null);
      }
    },
    [id, refresh],
  );

  const update = useCallback((patch: Partial<OwnFestival>) => setFestival((f) => ({ ...f, ...patch })), []);

  return { festival, setFestival, update, refresh, regenerate, generateError };
}
