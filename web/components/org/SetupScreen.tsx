"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { OwnFestival } from "@/lib/data/festivals";
import { errorText } from "@/lib/client/api";
import { patchFestival, useOwnFestival } from "@/lib/client/org-festival";
import { TICK_MS, setupDone, setupItems, setupStuck } from "@/lib/client/setup-steps";
import { siteHost } from "@/lib/client/theme-edit";
import { parseTheme } from "@/lib/theme/v2";
import { PhonePreview } from "./PhonePreview";
import { SetupChecklist } from "./SetupChecklist";
import { SetupSkeleton } from "./SetupSkeleton";
import { BTN_PRIMARY, BTN_SECONDARY, ERROR_TEXT, FIELD, INPUT } from "./styles";

/** /org/festivals/:id/setup (OrgThemeGen / OrgThemeFail): checklist + phone preview, polls every 3 s. */
export function SetupScreen({ initial }: { initial: OwnFestival }) {
  const router = useRouter();
  const { festival, regenerate, generateError } = useOwnFestival(initial, ["generating", "none"]);
  const theme = useMemo(() => parseTheme(festival.theme), [festival.theme]);
  const status = festival.theme_status;
  const building = status === "generating" || status === "none";
  const [ticks, setTicks] = useState(0);
  const [hint, setHint] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!building) return;
    const t = setInterval(() => setTicks((n) => n + 1), TICK_MS);
    return () => clearInterval(t);
  }, [building]);

  const again = (h?: string) => {
    setTicks(0);
    setError(null);
    void regenerate(h);
  };

  const publish = async () => {
    setPublishing(true);
    setError(null);
    try {
      await patchFestival(festival.id, { is_published: true });
      router.push(`/org/festivals/${festival.id}`);
    } catch (err) {
      setPublishing(false);
      setError(errorText(err, "Couldn't publish. Try again."));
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
                {siteHost(festival.website_url)} blocked us or took too long. Your page uses a clean default look for now,
                built from your logo. Publish it now or try again with a few words about your vibe.
              </p>
            </div>
            <label className={FIELD}>
              Describe your vibe instead (optional)
              <input
                value={hint}
                maxLength={300}
                onChange={(e) => setHint(e.target.value)}
                placeholder="black, neon green, hip-hop, condensed bold caps"
                className={INPUT}
              />
            </label>
            <div className="flex flex-wrap gap-2.5">
              <button type="button" onClick={() => again(hint)} className={`${BTN_PRIMARY} h-12 text-[15px]`}>
                Try again
              </button>
              <button type="button" onClick={publish} disabled={publishing} className={BTN_SECONDARY}>
                {publishing ? "Publishing…" : "Publish with the default look"}
              </button>
            </div>
            <div className="text-[13px] text-[#6A6A6A]">You can change the look any time in Theme.</div>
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
            {ready ? (
              <div className="flex flex-wrap gap-2.5">
                <button type="button" onClick={publish} disabled={publishing} className={`${BTN_PRIMARY} h-12 text-[15px]`}>
                  {publishing ? "Publishing…" : "Looks good, publish"}
                </button>
                <button type="button" onClick={() => again()} className={BTN_SECONDARY}>
                  Re-fetch from website
                </button>
              </div>
            ) : setupStuck(status, ticks) ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm text-[#8A8A8A]">
                  {status === "none" ? "Hasn’t started yet." : "Taking longer than usual."}
                </span>
                <button type="button" onClick={() => again()} className={BTN_SECONDARY}>
                  {status === "none" ? "Build my look" : "Try again"}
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
          theme={ready ? theme : null}
          label={failed ? "Default look" : "Live preview"}
        >
          {building ? <SetupSkeleton step={done} coverUrl={festival.cover_url} /> : undefined}
        </PhonePreview>
      </div>
    </div>
  );
}
