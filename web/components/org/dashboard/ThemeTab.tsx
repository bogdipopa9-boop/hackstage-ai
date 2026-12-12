"use client";

import { useEffect, useMemo, useState } from "react";
import type { OwnFestival } from "@/lib/data/festivals";
import { DEFAULT_THEME, type Theme } from "@/lib/theme/schema";
import { parseTheme } from "@/lib/theme/v2";
import { api, errorText } from "@/lib/client/api";
import { GENERATING_STUCK_MS } from "@/lib/client/setup-steps";
import { buttonShape, siteHost, withButtonShape, type ButtonShape } from "@/lib/client/theme-edit";
import { PhonePreview } from "../PhonePreview";
import { BTN, BTN_WHITE, ERROR_TEXT, SECTION_LABEL, chip } from "../styles";
import { ThemeSwatches } from "./ThemeSwatches";

const SHAPES: readonly { value: ButtonShape; label: string }[] = [
  { value: "pill", label: "Pill" },
  { value: "rounded", label: "Rounded" },
  { value: "square", label: "Square" },
];

/**
 * Theme tab (spec 05): phone preview (the real v2 festival screen), swatches, fonts, button shape,
 * "Try another look" with a hint, "Save and publish". Spinner while theme_status = generating.
 */
export function ThemeTab({
  festival,
  onRegenerate,
  generateError,
  onSaved,
}: {
  festival: OwnFestival;
  onRegenerate: (hint?: string) => Promise<void>;
  generateError: string | null;
  onSaved: (patch: Partial<OwnFestival>) => void;
}) {
  const stored = useMemo(() => parseTheme(festival.theme), [festival.theme]);
  const [shape, setShape] = useState<ButtonShape | null>(null);
  const [hint, setHint] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const generating = festival.theme_status === "generating";
  // A run that dies (time limit) never writes `failed`: after a while let the organizer start again.
  const [stuck, setStuck] = useState(false);
  const slow = generating && stuck;
  const base: Theme = stored ?? DEFAULT_THEME;
  const edited = shape ? withButtonShape(base, shape) : base;
  const currentShape = shape ?? buttonShape(base.button.radius);

  useEffect(() => {
    if (!generating) return;
    const t = window.setTimeout(() => setStuck(true), GENERATING_STUCK_MS);
    return () => window.clearTimeout(t);
  }, [generating]);

  const regenerate = async () => {
    setShape(null);
    setState("idle");
    setStuck(false);
    await onRegenerate(hint);
  };

  const saveAndPublish = async () => {
    setState("saving");
    try {
      if (stored || shape) {
        await api(`/api/festivals/${festival.id}/theme`, { method: "PUT", body: edited });
      }
      await api(`/api/festivals/${festival.id}`, { method: "PATCH", body: { is_published: true } });
      onSaved({ ...(stored || shape ? { theme: edited, theme_status: "ready" as const } : {}), is_published: true });
      setShape(null);
      setState("saved");
    } catch (err) {
      setErrorMsg(errorText(err, "Couldn't save. Try again."));
      setState("error");
    }
  };

  const source =
    festival.theme_status === "failed" || !stored
      ? "Clean default look for now. Try another look to build one from your site."
      : `Built from ${siteHost(festival.website_url)}. This is what fans see on your page.`;

  return (
    <div className="flex flex-col gap-[22px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 text-[28px] font-bold md:text-[30px]">Theme</h1>
          <div className="mt-1 text-sm text-[#8A8A8A]">{source}</div>
        </div>
        <div className="flex items-center gap-3">
          <span aria-live="polite" className={state === "error" ? ERROR_TEXT : "text-[13px] text-[#8A8A8A]"}>
            {state === "saved" ? "Saved and published" : state === "error" ? errorMsg : ""}
          </span>
          <button type="button" onClick={saveAndPublish} disabled={generating || state === "saving"} className={BTN_WHITE}>
            {state === "saving" ? "Saving…" : "Save and publish"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-10">
        <div className="relative mx-auto md:mx-0">
          <PhonePreview
            festival={{ slug: festival.slug, name: festival.name, logo_url: festival.logo_url, cover_url: festival.cover_url }}
            theme={stored ? edited : null}
            width={270}
          />
          {generating ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-[40px] bg-black/75" role="status">
              <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#3A3A3A] border-t-white" aria-hidden="true" />
              <span className="text-sm font-semibold">{slow ? "Taking longer than usual…" : "Building a new look…"}</span>
            </div>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-[22px]">
          <ThemeSwatches theme={base} />
          <div className="flex flex-wrap gap-3">
            <div className="flex-[1_1_180px] rounded-[14px] border border-[#1F1F1F] bg-[#111] px-4 py-3.5">
              <div className="text-xs text-[#8A8A8A]">Title font</div>
              <div
                className="mt-1 truncate text-2xl"
                style={{
                  fontFamily: `"${base.fonts.heading.family}", sans-serif`,
                  fontWeight: base.fonts.heading.weight,
                  textTransform: base.fonts.heading.transform,
                }}
              >
                {base.fonts.heading.family}
              </div>
            </div>
            <div className="flex-[1_1_180px] rounded-[14px] border border-[#1F1F1F] bg-[#111] px-4 py-3.5">
              <div className="text-xs text-[#8A8A8A]">Text font</div>
              <div
                className="mt-1 truncate text-xl"
                style={{ fontFamily: `"${base.fonts.body.family}", sans-serif`, fontWeight: base.fonts.body.weight }}
              >
                {base.fonts.body.family}
              </div>
            </div>
          </div>
          <div>
            <div className={`${SECTION_LABEL} mb-2.5`}>BUTTON SHAPE</div>
            <div role="radiogroup" aria-label="Button shape" className="flex gap-2">
              {SHAPES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  role="radio"
                  aria-checked={currentShape === s.value}
                  disabled={generating}
                  onClick={() => {
                    setShape(s.value);
                    setState("idle");
                  }}
                  className={chip(currentShape === s.value)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="mt-2 text-xs text-[#6A6A6A]">Square gives square corners on your page; pill and rounded use soft corners.</div>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="theme-hint" className="text-[13px] text-[#BDBDBD]">
              Not quite you? Tell the AI what to change
            </label>
            <div className="flex flex-wrap gap-2.5">
              <input
                id="theme-hint"
                value={hint}
                maxLength={300}
                onChange={(e) => setHint(e.target.value)}
                placeholder="darker photo, more green"
                className="h-11 min-w-0 flex-[1_1_220px] rounded-xl border border-[#2A2A2A] bg-[#0C0C0C] px-3.5 text-[15px] text-white outline-none placeholder:text-[#6A6A6A] focus:border-[#5A5A5A]"
              />
              <button type="button" onClick={regenerate} disabled={generating && !slow} className={`${BTN} h-11`}>
                {generating && !slow ? "Building…" : "Try another look"}
              </button>
            </div>
            {slow ? <span className="text-[13px] text-[#8A8A8A]">Taking longer than usual. You can start it again.</span> : null}
            {generateError ? <span className={ERROR_TEXT}>{generateError}</span> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
