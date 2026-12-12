"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PublicItem } from "@/lib/data/outputs";
import { api } from "@/lib/client/api";
import { formatLongDate } from "@/lib/client/landing";
import { FestTitle, splitName } from "./FestTitle";

/** Festival ended (FanStates): uploads closed, link to the videos that are out. */
export function UploadClosed({
  festival,
}: {
  festival: { slug: string; name: string; ends_on?: string; cover_url?: string | null };
}) {
  const [latest, setLatest] = useState<PublicItem | null>(null);

  useEffect(() => {
    let alive = true;
    api<PublicItem[]>(`/api/festivals/${encodeURIComponent(festival.slug)}/public-outputs`)
      .then((items) => alive && setLatest(items[0] ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [festival.slug]);

  const title = splitName(festival.name);
  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-black text-white">
      {festival.cover_url ? (
        <img
          src={festival.cover_url}
          alt=""
          className="absolute inset-x-0 top-0 h-[560px] w-full object-cover"
          style={{ filter: "grayscale(1) brightness(0.6)" }}
        />
      ) : null}
      <div
        className="absolute inset-x-0 top-0 h-[560px]"
        style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.3), rgba(0,0,0,0) 25%, rgba(0,0,0,0.9) 80%, #000)" }}
      />
      <div className="relative flex min-h-dvh flex-col justify-end gap-4 px-5 pb-[max(40px,calc(var(--safe-bottom)+16px))] pt-[300px]">
        <FestTitle text={title.text} accent={title.accent} className="text-[56px] leading-[0.84]" />
        {festival.ends_on ? (
          <div className="text-[15px] font-black uppercase tracking-[0.02em]">
            Uploads closed on {formatLongDate(festival.ends_on)}
          </div>
        ) : null}
        <p className="m-0 text-[15px] leading-[1.45] text-white/75">
          {latest
            ? "Thanks to everyone who filmed. Watch the videos the crowd made:"
            : "Thanks to everyone who filmed. The videos are being edited."}
        </p>
        {latest ? (
          <Link
            href={`/v/${latest.id}`}
            className="flex h-[52px] items-center justify-center rounded-fest-pill bg-fest-primary text-sm font-extrabold uppercase tracking-[0.05em] text-fest-on-primary"
          >
            Watch the latest video
          </Link>
        ) : null}
        <Link href="/" className="p-2 text-center text-[15px] font-semibold text-white/75">
          All festivals
        </Link>
      </div>
    </div>
  );
}
