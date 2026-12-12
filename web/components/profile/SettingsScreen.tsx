"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { NAV_FORWARD } from "@/components/app/PageTransition";
import { logOut } from "@/lib/client/auth";
import { useMe } from "@/lib/client/me";
import { useUploads } from "@/lib/client/upload";
import { AuthGate } from "./AuthGate";
import { ScreenHeader } from "./ScreenHeader";

const GROUP = "overflow-hidden rounded-[18px] border border-[#1F1F1F] bg-[#0C0C0C]";
const LBL = "px-1 pb-2 text-xs font-semibold tracking-[0.08em] text-[#8A8A8A]";

function Row({ children, first = false }: { children: ReactNode; first?: boolean }) {
  return (
    <div className={`flex items-center gap-3 px-4 py-3.5 text-[15px] ${first ? "" : "border-t border-[#1A1A1A]"}`}>{children}</div>
  );
}

/**
 * /me/settings (FanSettings), limited to what the MVP backs: location note, about, the festival dashboard
 * link (festival accounts only), log out. Notifications moved to /me/notifications (bell on the landing
 * page); "Are you a festival?" is gone since sign up asks "Who are you?" (12 Dec, Razvan's request).
 */
export function SettingsScreen() {
  const me = useMe((s) => s.me);
  const email = useMe((s) => s.email);
  const sending = useUploads((s) => s.phase === "sending");
  const [confirming, setConfirming] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const leave = () => {
    setLeaving(true);
    void logOut();
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-[22px] px-4 pb-10 pt-[var(--top)]">
      <AuthGate signedOut="login" />
      <ScreenHeader back="/me" title="Settings" />

      <div>
        <div className={LBL}>GENERAL</div>
        <div className={GROUP}>
          <Row first>
            <span className="flex-1">
              Location for &ldquo;closest to you&rdquo;
              <span className="mt-0.5 block text-xs text-[#8A8A8A]">Asked by your browser, only while using the app</span>
            </span>
          </Row>
        </div>
      </div>

      <div>
        <div className={LBL}>ABOUT</div>
        <div className={GROUP}>
          <Row first>
            <span className="flex-1">
              How your clips are used
              <span className="mt-0.5 block text-xs text-[#8A8A8A]">
                Festivals cut your clips into reels and aftermovies. Your name and photo roll in the credits.
              </span>
            </span>
          </Row>
        </div>
      </div>

      {me?.kind === "festival" ? (
        <div>
          <div className={LBL}>FESTIVAL</div>
          <div className={GROUP}>
            <Link href="/org" transitionTypes={[NAV_FORWARD]} className="flex items-center gap-3 px-4 py-3.5 text-[15px]">
              <span className="flex-1">Your festival dashboard</span>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A8A8A" strokeWidth="2.2" strokeLinecap="round">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </Link>
          </div>
        </div>
      ) : null}

      <div className="mt-auto">
        <div className={LBL}>ACCOUNT</div>
        <div className={GROUP}>
          {confirming ? (
            <div className="flex flex-col gap-3 px-4 py-3.5 text-[15px]" role="group" aria-label="Log out while sending">
              <span>Your clips are still sending. Logging out stops them.</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={leave}
                  disabled={leaving}
                  className="h-10 flex-1 rounded-xl bg-white text-sm font-semibold text-black disabled:opacity-40"
                >
                  {leaving ? "Logging out…" : "Log out anyway"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  disabled={leaving}
                  className="h-10 flex-1 rounded-xl border border-[#2A2A2A] bg-[#141414] text-sm font-semibold text-white"
                >
                  Keep sending
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={leaving}
              onClick={() => (sending ? setConfirming(true) : leave())}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[15px] font-semibold text-white disabled:opacity-60"
            >
              <span className="flex-1">
                {leaving ? "Logging out…" : "Log out"}
                {email ? <span className="mt-0.5 block text-xs font-normal text-[#8A8A8A]">Logged in as {email}</span> : null}
              </span>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8A8A8A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
              </svg>
            </button>
          )}
        </div>
        <div className="mt-3 text-center text-xs text-[#5A5A5A]">CROWDCUT 0.1</div>
      </div>
    </div>
  );
}
