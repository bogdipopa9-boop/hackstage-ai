"use client";

import { useState } from "react";
import { useOrigin } from "@/lib/client/origin";
import { displayLink, qrPosterBlob } from "@/lib/client/qr";
import { copyText, shareLink, startDownload } from "@/lib/client/share";
import { BTN, BTN_WHITE, CARD, SECTION_LABEL } from "../styles";
import { QrCode } from "./QrCode";

/** QR + festival link (/f/:slug) with Copy link, Download QR poster, Share (spec 05 empty state). */
export function ShareFestival({ slug, name, compact = false }: { slug: string; name: string; compact?: boolean }) {
  const origin = useOrigin();
  const url = origin ? `${origin}/f/${slug}` : "";
  const [note, setNote] = useState<string | null>(null);

  const flash = (text: string) => {
    setNote(text);
    window.setTimeout(() => setNote(null), 2200);
  };

  const copy = async () => flash((await copyText(url)) ? "Link copied" : "Couldn't copy the link");
  const share = async () => {
    const r = await shareLink({ title: name, text: `Film it, send it, be in the ${name} aftermovie.`, url });
    if (r === "copied") flash("Link copied");
    if (r === "failed") flash("Couldn't share the link");
  };
  const poster = async () => {
    const font = getComputedStyle(document.body).fontFamily || "sans-serif";
    const blob = await qrPosterBlob({ url, name, font });
    if (!blob) return flash("Couldn't make the poster");
    const href = URL.createObjectURL(blob);
    startDownload(href, `${slug}-qr-poster.png`);
    window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
  };

  return (
    <section className={`${CARD} flex flex-wrap items-center gap-7 ${compact ? "p-5" : "p-6"}`}>
      <QrCode url={url} size={compact ? 150 : 196} label={`QR code to the ${name} page`} />
      <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-3.5">
        <div className={SECTION_LABEL}>YOUR FESTIVAL LINK</div>
        <div className="break-all text-xl font-bold sm:text-2xl">{url ? displayLink(url) : `…/f/${slug}`}</div>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={copy} disabled={!url} className={BTN_WHITE}>
            Copy link
          </button>
          <button type="button" onClick={poster} disabled={!url} className={BTN}>
            Download QR poster
          </button>
          <button type="button" onClick={share} disabled={!url} className={BTN}>
            Share
          </button>
        </div>
        <div aria-live="polite" className="min-h-[18px] text-[13px] text-[#8A8A8A]">
          {note}
        </div>
      </div>
    </section>
  );
}
