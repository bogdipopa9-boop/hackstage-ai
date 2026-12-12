"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { OwnFestival } from "@/lib/data/festivals";
import { api, errorText } from "@/lib/client/api";
import { patchFestival, useOwnFestival } from "@/lib/client/org-festival";
import { TICK_MS, setupDone, setupItems, setupStuck } from "@/lib/client/setup-steps";
import { colorSourceLabel, siteHost, themeWithColor } from "@/lib/client/theme-edit";
import { DEFAULT_THEME, type Theme } from "@/lib/theme/schema";
import { festivalLogo, parseTheme } from "@/lib/theme/v2";
import { ThemeSwatches } from "./dashboard/ThemeSwatches";
import { ImageSlot } from "./ImageSlot";
import { PhonePreview } from "./PhonePreview";
import { SetupChecklist } from "./SetupChecklist";
import { SetupSkeleton } from "./SetupSkeleton";
import { BTN_PRIMARY, BTN_SECONDARY, ERROR_TEXT, SECTION_LABEL } from "./styles";

/**
 * /org/festivals/:id/setup (OrgThemeGen / OrgThemeFail): checklist + phone preview, polls every 3 s.
 * When the site could not be read, the organizer picks the colour and uploads the logo right here.
 */
export function SetupScreen({ initial }: { initial: OwnFestival }) {
  const router = useRouter();
  const { festival, regenerate, refresh, generateError } = useOwnFestival(initial, ["generating", "none"]);
  const theme = useMemo(() => parseTheme(festival.theme), [festival.theme]);
  const status = festival.theme_status;
  const building = status === "generating" || status === "none";
  const [ticks, setTicks] = useState(0);
  const [color, setColor] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const host = siteHost(festival.website_url);
  const edited: Theme | null = (color && themeWithColor(festival.theme, color)) || theme;
  const logo = festivalLogo(theme, festival.logo_url);

  useEffect(() => {
    if (!building) return;
    const t = setInterval(() => setTicks((n) => n + 1), TICK_MS);
    return () => clearInterval(t);
  }, [building]);

  const again = () => {
    setTicks(0);
    setError(null);
    setColor(null);
    void regenerate();
  };

  /** Publishes; a colour picked on the failed screen is saved first (PUT /theme). */
  const publish = async () => {
    setPublishing(true);
    setError(null);
    try {
      const picked = color ? themeWithColor(festival.theme, color) : null;
      if (picked) await api(`/api/festivals/${festival.id}/theme`, { method: "PUT", body: picked });
      await patchFestival(festival.id, { is_published: true });
      router.push(`/org/festivals/${festival.id}`);
    } catch (err) {
      setPublishing(false);
      setError(errorText(err, "Couldn't publish. Try again."));
    }
  };

  const saveLogo = async (logo_path: string) => {
    setError(null);
    try {
      await patchFestival(festival.id, { logo_path });
      await refresh();
    } catch (err) {
      setError(errorText(err, "Couldn't save the logo. Try again."));
    }
  };

  const done = setupDone(status, ticks);
  const capture = { slug: festival.slug, name: festival.name, logo_url: festival.logo_url, cover_url: festival.cover_url };
  const failed = status === "failed";
  const ready = status === "ready";

  return (
    <div className="mx-auto mt-10 flex w-full max-w-[1100px] flex-wrap items-start gap-16">
      <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-[26px]">
        {failed ? (
          <>
            <div>
              <h1 className="m-0 text-[32px] font-bold sm:text-[36px]">We couldn&rsquo;t read your website</h1>
              <p className="mb-0 mt-2 text-[15px] leading-[1.45] text-[#9A9A9A]">
                {host} blocked us or took too long. Pick your colour and add your logo here, then publish. Or try
                again.
              </p>
            </div>
            <ThemeSwatches
              theme={edited ?? DEFAULT_THEME}
              source={color ? "Your colour" : theme ? colorSourceLabel(theme, host) : "CrowdCut's default"}
              disabled={publishing}
              onChange={setColor}
            />
            <div className="flex flex-col gap-2">
              <div className={SECTION_LABEL}>LOGO</div>
              <div className="max-w-[320px]">
                <ImageSlot kind="logo" label="Logo" currentUrl={logo} onUploaded={(path) => saveLogo(path)} onBusy={setLogoBusy} />
              </div>
              <div className="text-xs text-[#6A6A6A]">{logo ? "Shown at the top of your camera page." : "Without a logo, fans see your festival name."}</div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={publish}
                disabled={publishing || logoBusy}
                className={`${BTN_PRIMARY} h-12 text-[15px]`}
              >
                {publishing ? "Publishing…" : "Publish with this look"}
              </button>
              <button type="button" onClick={again} disabled={publishing} className={BTN_SECONDARY}>
                Try again
              </button>
            </div>
            <div className="text-[13px] text-[#6A6A6A]">You can change your logo and colour any time in Theme.</div>
          </>
        ) : (
          <>
            <div>
              <h1 className="m-0 text-[32px] font-bold sm:text-[36px]">
                {ready ? "Your festival page is ready" : "Getting your logo and colour…"}
              </h1>
              <p className="mb-0 mt-2 text-[15px] text-[#9A9A9A]">
                We take your logo and brand colour from your website. Fans film straight from your page.
              </p>
            </div>
            <SetupChecklist items={setupItems(festival.website_url, theme, festival.logo_url)} done={done} />
            {ready ? <FoundBrand theme={theme} logo={logo} host={host} /> : null}
            {ready ? (
              <div className="flex flex-wrap gap-2.5">
                <button type="button" onClick={publish} disabled={publishing} className={`${BTN_PRIMARY} h-12 text-[15px]`}>
                  {publishing ? "Publishing…" : "Looks good, publish"}
                </button>
                <button type="button" onClick={again} className={BTN_SECONDARY}>
                  Re-fetch from website
                </button>
              </div>
            ) : setupStuck(status, ticks) ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm text-[#8A8A8A]">
                  {status === "none" ? "Hasn’t started yet." : "Taking longer than usual."}
                </span>
                <button type="button" onClick={again} className={BTN_SECONDARY}>
                  {status === "none" ? "Fetch from website" : "Try again"}
                </button>
              </div>
            ) : null}
          </>
        )}
        {error || generateError ? (
          <p role="alert" className={`m-0 ${ERROR_TEXT}`}>
            {error ?? generateError}
          </p>
        ) : null}
        <Link href={`/org/festivals/${festival.id}`} className="self-start text-[13px] text-[#8A8A8A]">
          Skip to the dashboard →
        </Link>
      </div>
      <div className="mx-auto flex-[0_0_auto]">
        <PhonePreview
          festival={capture}
          theme={ready ? theme : failed ? edited : null}
          label="Live preview"
        >
          {building ? <SetupSkeleton step={done} coverUrl={festival.cover_url} /> : undefined}
        </PhonePreview>
      </div>
    </div>
  );
}

/** What the website gave (ready): the logo on black and the colour swatch with where it came from. */
function FoundBrand({ theme, logo, host }: { theme: Theme | null; logo: string | null; host: string }) {
  const hex = (theme ?? DEFAULT_THEME).colors.primary.toUpperCase();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
      <div className="flex h-[72px] min-w-0 items-center justify-center overflow-hidden rounded-[14px] border border-[#1F1F1F] bg-black px-3">
        {logo ? (
          <img src={logo} alt="Your logo" className="max-h-[48px] max-w-full object-contain" />
        ) : (
          <span className="text-xs text-[#6A6A6A]">No logo: fans see your name</span>
        )}
      </div>
      <div className="flex h-[72px] items-center gap-2.5 rounded-[14px] border border-[#1F1F1F] bg-[#0C0C0C] px-3">
        <span className="h-10 w-10 shrink-0 rounded-[10px] border border-[#2A2A2A]" style={{ background: hex }} aria-hidden="true" />
        <span className="flex flex-col gap-0.5">
          <span className="font-mono text-sm text-white">{hex}</span>
          <span className="text-xs text-[#8A8A8A]">{colorSourceLabel(theme, host)}</span>
        </span>
      </div>
    </div>
  );
}
