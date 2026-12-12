"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { api } from "@/lib/client/api";
import { fanLogOut } from "@/lib/client/log-out";
import { ScreenHeader } from "./ScreenHeader";

const GROUP = "overflow-hidden rounded-[18px] border border-[#1F1F1F] bg-[#0C0C0C]";
const LBL = "px-1 pb-2 text-xs font-semibold tracking-[0.08em] text-[#8A8A8A]";

function Row({ children, first = false }: { children: ReactNode; first?: boolean }) {
  return (
    <div className={`flex items-center gap-3 px-4 py-3.5 text-[15px] ${first ? "" : "border-t border-[#1A1A1A]"}`}>{children}</div>
  );
}

/** /me/settings (FanSettings), limited to what the MVP backs: location note, about, log out. */
export function SettingsScreen() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const logOut = async () => {
    if (!window.confirm("Log out of CROWDCUT on this device?")) return;
    await fanLogOut();
    router.replace("/");
    router.refresh();
  };

  const deleteAccount = async () => {
    if (!window.confirm("Delete your account and all your clips? This can't be undone.")) return;
    setBusy(true);
    try {
      await api("/api/me", { method: "DELETE" });
      await fanLogOut();
      router.replace("/");
      router.refresh();
    } catch {
      setMsg("Couldn't delete your account. Try again.");
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-[22px] px-4 pb-10 pt-[var(--top)]">
      <ScreenHeader back="/me" title="Settings" />

      <div>
        <div className={LBL}>NOTIFICATIONS</div>
        <div className={GROUP}>
          <Row first>
            <span className="flex-1">
              Your video is out
              <span className="mt-0.5 block text-xs text-[#8A8A8A]">
                Email to your account address
              </span>
            </span>
            <Link href="/me" className="text-sm text-[#BDBDBD]">
              Edit
            </Link>
          </Row>
        </div>
      </div>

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
          <Row>
            <span className="flex-1">Are you a festival?</span>
            <Link href="/org/login" className="text-sm text-[#BDBDBD]">
              List yours
            </Link>
          </Row>
        </div>
      </div>

      <div className="mt-auto flex flex-col gap-1 text-center">
        <button type="button" onClick={logOut} className="p-2.5 text-[15px] font-semibold text-white">
          Log out
        </button>
        {msg ? <div className="text-sm text-[#BDBDBD]">{msg}</div> : null}
        <button type="button" disabled={busy} onClick={deleteAccount} className="p-2.5 text-sm text-[#FF6F66]">
          Delete my account
        </button>
        <span className="text-xs text-[#5A5A5A]">CROWDCUT 0.1</span>
      </div>
    </div>
  );
}
