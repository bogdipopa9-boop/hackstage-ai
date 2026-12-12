"use client";

import { useEffect, useMemo, useState } from "react";
import type { OwnFestival } from "@/lib/data/festivals";
import { DEFAULT_THEME, type Theme } from "@/lib/theme/schema";
import { festivalLogo, parseTheme } from "@/lib/theme/v2";
import { api, errorText } from "@/lib/client/api";
import { fetchOwnFestival, patchFestival } from "@/lib/client/org-festival";
import { GENERATING_STUCK_MS } from "@/lib/client/setup-steps";
import { colorSourceLabel, siteHost, themeWithColor } from "@/lib/client/theme-edit";
import { ImageSlot } from "../ImageSlot";
import { PhonePreview } from "../PhonePreview";
import { BTN, BTN_WHITE, ERROR_TEXT, SECTION_LABEL } from "../styles";
import { ThemeSwatches } from "./ThemeSwatches";

/**
 * Theme tab (12 Dec 2026): the festival's branding is its logo and one colour, nothing else.
 * Phone preview (the real festival camera screen), the logo (uploaded, else scraped), one colour
 * swatch with a colour input, "Re-fetch from website" and "Save and publish".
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
  const [color, setColor] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const generating = festival.theme_status === "generating";
  // A run that dies (time limit) never writes `failed`: after a while let the organizer start again.
  const [stuck, setStuck] = useState(false);
  const slow = generating && stuck;
  const base: Theme = stored ?? DEFAULT_THEME;
  const edited: Theme = (color && themeWithColor(festival.theme, color)) || base;
  const host = siteHost(festival.website_url);
  const logo = festivalLogo(stored, festival.logo_url);

  useEffect(() => {
    if (!generating) return;
    const t = window.setTimeout(() => setStuck(true), GENERATING_STUCK_MS);
    return () => window.clearTimeout(t);
  }, [generating]);

  const refetch = async () => {
    setColor(null);
    setState("idle");
    setStuck(false);
    await onRegenerate();
  };

  const saveAndPublish = async () => {
    setState("saving");
    try {
      if (color) await api(`/api/festivals/${festival.id}/theme`, { method: "PUT", body: edited });
      await patchFestival(festival.id, { is_published: true });
      onSaved({ ...(color ? { theme: edited, theme_status: "ready" as const } : {}), is_published: true });
      setColor(null);
      setState("saved");
    } catch (err) {
      setErrorMsg(errorText(err, "Couldn't save. Try again."));
      setState("error");
    }
  };

  const saveLogo = async (logo_path: string) => {
    setLogoError(null);
    try {
      await patchFestival(festival.id, { logo_path });
      const next = await fetchOwnFestival(festival.id);
      if (next) onSaved({ logo_path: next.logo_path, logo_url: next.logo_url });
    } catch (err) {
      setLogoError(errorText(err, "Couldn't save the logo. Try again."));
    }
  };

  const logoNote = festival.logo_url
    ? "Your uploaded logo. It is used instead of the one on your site."
    : stored?.logoUrl
      ? `From ${host}. Upload one to replace it.`
      : `No logo found on ${host}: fans see your name. Upload one.`;

  return (
    <div className="flex flex-col gap-[22px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 text-[28px] font-bold md:text-[30px]">Theme</h1>
          <div className="mt-1 text-sm text-[#8A8A8A]">Your logo and colour on CrowdCut&apos;s camera page. This is what fans see.</div>
        </div>
        <div className="flex items-center gap-3">
          <span aria-live="polite" className={state === "error" ? ERROR_TEXT : "text-[13px] text-[#8A8A8A]"}>
            {state === "saved" ? "Saved and published" : state === "error" ? errorMsg : ""}
          </span>
          <button type="button" onClick={saveAndPublish} disabled={generating || logoBusy || state === "saving"} className={BTN_WHITE}>
            {state === "saving" ? "Saving…" : "Save and publish"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-10">
        <div className="relative mx-auto md:mx-0">
          <PhonePreview
            festival={{ slug: festival.slug, name: festival.name, logo_url: festival.logo_url, cover_url: festival.cover_url }}
            theme={edited}
            width={270}
          />
          {generating ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-[40px] bg-black/75" role="status">
              <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#3A3A3A] border-t-white" aria-hidden="true" />
              <span className="text-sm font-semibold">{slow ? "Taking longer than usual…" : `Reading ${host}…`}</span>
            </div>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-[22px]">
          <div className="flex flex-col gap-2">
            <div className={SECTION_LABEL}>LOGO</div>
            <div className="max-w-[320px]">
              <ImageSlot kind="logo" label="Logo" currentUrl={logo} onUploaded={(path) => saveLogo(path)} onBusy={setLogoBusy} />
            </div>
            <div className="text-xs text-[#6A6A6A]">{logoNote}</div>
            {logoError ? <span className={ERROR_TEXT}>{logoError}</span> : null}
          </div>

          <ThemeSwatches
            theme={edited}
            source={color ? "Your colour (not saved yet)" : stored ? colorSourceLabel(stored, host) : "CrowdCut's default"}
            disabled={generating}
            onChange={(hex) => {
              setColor(hex);
              setState("idle");
            }}
          />

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <button type="button" onClick={refetch} disabled={generating && !slow} className={`${BTN} h-11`}>
                {generating && !slow ? "Fetching…" : "Re-fetch from website"}
              </button>
              <span className="text-xs text-[#6A6A6A]">Takes the logo and colour from {host} again.</span>
            </div>
            {slow ? <span className="text-[13px] text-[#8A8A8A]">Taking longer than usual. You can start it again.</span> : null}
            {generateError ? <span className={ERROR_TEXT}>{generateError}</span> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
