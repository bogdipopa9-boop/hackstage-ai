"use client";

import { useState } from "react";
import { FestTitle } from "./FestTitle";

/** Camera denied / unavailable (FanStates): replaces the hold button; the + keeps working. */
export function CameraOff({ denied, onChoose }: { denied: boolean; onChoose: () => void }) {
  const [help, setHelp] = useState(false);
  return (
    <div className="absolute inset-x-5 bottom-[max(40px,calc(var(--safe-bottom)+16px))] flex flex-col">
      <div className="flex h-14 w-14 items-center justify-center rounded-fest-v2 border border-white/10 bg-black/40">
        <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
          <circle cx="12" cy="13" r="3.5" />
          <path d="M3 3l18 18" />
        </svg>
      </div>
      <FestTitle as="h2" text="Camera is" accent="off" className="mt-4 text-[40px]" />
      <p className="mt-2 text-[15px] leading-[1.45] text-white/75">
        {denied
          ? "You said no to the camera earlier. Turn it on in your browser settings, or send clips you already filmed."
          : "We can't use a camera in this browser. Send clips you already filmed."}
      </p>
      {help ? (
        <p className="mt-2 text-[13px] leading-[1.45] text-white/60">
          iPhone: Settings › Safari › Camera › Allow. Android Chrome: tap the lock next to the address, then Permissions ›
          Camera. Then reload this page.
        </p>
      ) : null}
      <div className="mt-5 flex flex-col gap-2">
        <button
          type="button"
          onClick={onChoose}
          className="h-[52px] rounded-fest-pill bg-fest-primary text-sm font-extrabold uppercase tracking-[0.05em] text-fest-on-primary"
        >
          Choose from library
        </button>
        {denied ? (
          <button type="button" onClick={() => setHelp((h) => !h)} className="p-2 text-[15px] font-semibold text-white/75">
            How to turn the camera on
          </button>
        ) : null}
      </div>
    </div>
  );
}
