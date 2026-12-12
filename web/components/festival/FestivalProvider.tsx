"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { PublicFestival } from "@/lib/data/festivals";
import type { Theme } from "@/lib/theme/schema";
import { festivalStyle, parseTheme } from "@/lib/theme/v2";
import { api } from "@/lib/client/api";
import { OfflineBanner } from "./OfflineBanner";

type FestivalContextValue = { festival: PublicFestival; theme: Theme | null; ended: boolean };

const FestivalContext = createContext<FestivalContextValue | null>(null);

export function useFestival(): FestivalContextValue {
  const ctx = useContext(FestivalContext);
  if (!ctx) throw new Error("useFestival must be used inside <FestivalProvider>");
  return ctx;
}

const POLL_MS = 3000;

/**
 * Wrapper for /f/[slug]/*: the festival accent (lib/theme/v2.ts; fonts and the rest are CrowdCut's)
 * and polling every 3 s while the theme is still generating. No fade on the wrapper: it replaces the
 * camera skeleton (CaptureSkeleton) whose buttons sit where the real ones are, so fading the whole
 * screen in would blink them; the camera screen fades in only what is new (logo, + button, camera).
 */
export function FestivalProvider({
  initial,
  ended,
  children,
}: {
  initial: PublicFestival;
  ended: boolean;
  children: ReactNode;
}) {
  const [festival, setFestival] = useState(initial);
  const theme = useMemo(() => parseTheme(festival.theme), [festival.theme]);

  useEffect(() => {
    if (festival.theme_status !== "generating") return;
    const id = setInterval(async () => {
      try {
        const next = await api<PublicFestival>(`/api/festivals/${encodeURIComponent(festival.slug)}`);
        setFestival(next);
      } catch {
        // keep polling
      }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [festival.theme_status, festival.slug]);

  const value = useMemo(() => ({ festival, theme, ended }), [festival, theme, ended]);

  return (
    <FestivalContext.Provider value={value}>
      <div
        className="flex min-h-dvh flex-1 flex-col bg-black text-white font-fest-body"
        style={festivalStyle(theme)}
      >
        <OfflineBanner />
        {children}
      </div>
    </FestivalContext.Provider>
  );
}
