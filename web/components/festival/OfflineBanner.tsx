"use client";

import { useOnline } from "@/lib/client/online";
import { useUploads } from "@/lib/client/upload";
import { clips } from "@/lib/client/format";

/** Offline on a festival page: "No signal. N clips will send when you're back." */
export function OfflineBanner() {
  const online = useOnline();
  const pending = useUploads((s) => s.files.filter((f) => f.status !== "done" && f.status !== "failed").length);
  if (online || pending === 0) return null;
  return (
    <div
      role="status"
      className="fixed left-3 right-3 top-[var(--top)] z-50 mx-auto flex max-w-[536px] items-center gap-2.5 rounded-fest-pill border border-white/10 bg-[#1F272B] px-4 py-3 text-[13px] font-bold text-white"
    >
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
        <path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0M3 3l18 18" />
      </svg>
      No signal. {clips(pending)} will send when you&apos;re back.
    </div>
  );
}
