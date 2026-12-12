"use client";

import Link from "next/link";
import { useMe } from "@/lib/client/me";
import { clips } from "@/lib/client/format";
import { CreditsPreview } from "./CreditsPreview";
import { NotifyEmail } from "./NotifyEmail";

/** BPSent: "You're in." with the end-credits preview, ping-me email, Done / Add more clips. */
export function SentView({ sentCount, slug }: { sentCount: number; slug: string }) {
  const me = useMe((s) => s.me);
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col bg-black px-5 pb-[max(36px,calc(var(--safe-bottom)+16px))] pt-[calc(var(--top)+16px)] text-white">
      <svg aria-hidden="true" width="34" height="30" viewBox="0 0 16 14">
        <path d="M0 0h16L8 14z" fill="var(--c-primary)" />
      </svg>
      {sentCount > 0 ? (
        <>
          <h1 className="fest-heading m-0 mt-[18px] text-[56px] leading-[0.84]">
            You&apos;re <span className="text-fest-primary">in.</span>
          </h1>
          <p className="m-0 mt-3.5 text-base leading-[1.45] text-white/75">
            {clips(sentCount)} sent. If they make the cut, your name and photo roll at the end of the video. We&apos;ll ping
            you when it drops.
          </p>
          <div className="mt-[22px]">
            <CreditsPreview name={me?.display_name ?? ""} avatarUrl={me?.avatar_url ?? null} />
          </div>
          <div className="mt-[18px]">
            <NotifyEmail />
          </div>
        </>
      ) : (
        <>
          <h1 className="fest-heading m-0 mt-[18px] text-[56px] leading-[0.84]">Nothing sent</h1>
          <p className="m-0 mt-3.5 text-base leading-[1.45] text-white/75">No clips went through this time. Try again when you have signal.</p>
        </>
      )}
      <div className="mt-auto flex flex-col gap-3.5 pt-8">
        <Link
          href="/"
          className="flex h-[52px] items-center justify-center rounded-fest-pill bg-fest-primary text-sm font-extrabold uppercase tracking-[0.05em] text-fest-on-primary"
        >
          Done
        </Link>
        <Link href={`/f/${slug}`} className="p-2 text-center text-[15px] font-semibold">
          Add more clips
        </Link>
      </div>
    </div>
  );
}
