"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { previewStatus, previewTheme, previewWebsite, type BrandPreview, type PreviewState } from "@/lib/client/brand-preview";
import { siteHost } from "@/lib/client/theme-edit";
import { PhonePreview } from "./PhonePreview";
import { SECTION_LABEL } from "./styles";

/** Pause after the last keystroke before the website is read. */
export const PREVIEW_DEBOUNCE_MS = 700;

async function fetchBrandPreview(url: string, signal: AbortSignal): Promise<BrandPreview> {
  const res = await fetch("/api/org/brand-preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  if (!res.ok) throw new Error(`brand-preview ${res.status}`);
  return (await res.json()) as BrandPreview;
}

/**
 * Reads the typed website for its logo and colour: ~700 ms after typing stops, or at once on
 * `check()` (blur). One request at a time: a newer URL aborts the previous one, and a late answer
 * for an older URL is ignored. The same URL is never asked twice in a row.
 */
export function useBrandPreview(website: string) {
  const [state, setState] = useState<PreviewState>({ kind: "idle" });
  const asked = useRef<string | null>(null);
  const inflight = useRef<AbortController | null>(null);
  const url = previewWebsite(website);

  const run = useCallback((target: string | null) => {
    if (!target) {
      inflight.current?.abort();
      inflight.current = null;
      asked.current = null;
      setState({ kind: "idle" });
      return;
    }
    if (target === asked.current) return;
    inflight.current?.abort();
    const ctrl = new AbortController();
    inflight.current = ctrl;
    asked.current = target;
    const host = siteHost(target);
    setState({ kind: "loading", host });
    fetchBrandPreview(target, ctrl.signal)
      .then((preview) => {
        if (inflight.current !== ctrl) return;
        setState({ kind: "done", preview });
      })
      .catch(() => {
        if (inflight.current !== ctrl || ctrl.signal.aborted) return;
        asked.current = null; // a blur or the next pause may try the same site again
        setState({ kind: "error", host });
      })
      .finally(() => {
        if (inflight.current === ctrl) inflight.current = null;
      });
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => run(url), url ? PREVIEW_DEBOUNCE_MS : 0);
    return () => window.clearTimeout(t);
  }, [url, run]);

  useEffect(() => () => inflight.current?.abort(), []);

  const check = useCallback(() => run(url), [run, url]);
  return { state, check };
}

/**
 * "FROM YOUR WEBSITE" (Create listing): status line, the found logo on black, the colour swatch and
 * the festival camera screen with that logo and colour. An uploaded logo wins over the found one.
 */
export function WebsitePreview({ state, name, uploadedLogo }: { state: PreviewState; name: string; uploadedLogo: string | null }) {
  const preview = state.kind === "done" ? state.preview : null;
  const theme = previewTheme(preview);
  const logo = uploadedLogo ?? preview?.logoUrl ?? null;
  const color = preview?.color?.toUpperCase() ?? null;
  const loading = state.kind === "loading";
  return (
    <div className="flex flex-col gap-3">
      <div className={SECTION_LABEL}>FROM YOUR WEBSITE</div>
      <div aria-live="polite" className="flex items-center gap-2 text-[13px] text-[#8A8A8A]">
        {loading ? (
          <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-[#3A3A3A] border-t-white" aria-hidden="true" />
        ) : null}
        <span className={state.kind === "done" && preview?.logoUrl && preview.color ? "text-white" : undefined}>
          {previewStatus(state)}
        </span>
      </div>
      {logo || color ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
          <div className="flex h-[72px] min-w-0 items-center justify-center overflow-hidden rounded-[14px] border border-[#1F1F1F] bg-black px-3">
            {logo ? (
              <img src={logo} alt="Your logo" className="max-h-[48px] max-w-full object-contain" />
            ) : (
              <span className="text-xs text-[#6A6A6A]">No logo found</span>
            )}
          </div>
          <div className="flex h-[72px] items-center gap-2.5 rounded-[14px] border border-[#1F1F1F] bg-[#0C0C0C] px-3">
            <span
              className="h-10 w-10 shrink-0 rounded-[10px] border border-[#2A2A2A]"
              style={{ background: color ?? "transparent" }}
              aria-hidden="true"
            />
            <span className="font-mono text-sm text-white">{color ?? "No colour"}</span>
          </div>
        </div>
      ) : null}
      <div className={`mx-auto mt-1 transition-opacity duration-300 ${loading ? "opacity-50" : "opacity-100"}`}>
        <PhonePreview
          // Remount when the logo changes so a logo that failed to load does not stick.
          key={logo ?? "none"}
          festival={{ slug: "preview", name: name.trim() || "Your festival", logo_url: uploadedLogo }}
          theme={theme}
          width={240}
          label="Your camera page"
        />
      </div>
    </div>
  );
}
