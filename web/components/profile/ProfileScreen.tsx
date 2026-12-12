"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CreditedVideo, MySubmissionGroup } from "@/lib/data/me";
import { api } from "@/lib/client/api";
import { uploadAvatar } from "@/lib/client/avatar";
import { formatDuration } from "@/lib/client/format";
import { logOut } from "@/lib/client/auth";
import { useMe } from "@/lib/client/me";
import { isDemoMode } from "@/lib/demo/festivals";
import { welcomeHref } from "@/lib/auth/routing";
import { AuthGate } from "./AuthGate";
import { AvatarButton } from "./AvatarButton";
import { AvatarInputs } from "./AvatarInputs";
import { ProfileFields } from "./ProfileFields";
import { ScreenHeader, SQUARE_BTN } from "./ScreenHeader";

type Mine = { festivals: MySubmissionGroup[]; credited_videos: CreditedVideo[] };

const LABEL = "px-1 text-xs font-semibold tracking-[0.08em] text-[#8A8A8A]";

/**
 * /me (FanProfile): photo + name, notify email, your videos, clips you sent, remove clips, delete account.
 * Needs an account (12 Dec): signed out -> log in; nothing of a profile shows until it has loaded.
 */
export function ProfileScreen() {
  const me = useMe((s) => s.me);
  const status = useMe((s) => s.status);
  const [mine, setMine] = useState<Mine | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const libraryRef = useRef<HTMLInputElement>(null);

  const loadMine = () =>
    // Demo mode has no database: nothing was really sent, so don't ask the server (it would answer 500).
    (isDemoMode() ? Promise.resolve<Mine>({ festivals: [], credited_videos: [] }) : api<Mine>("/api/me/submissions"))
      .then(setMine)
      .catch(() => setMine({ festivals: [], credited_videos: [] }));

  useEffect(() => {
    void useMe
      .getState()
      .load()
      .then((m) => (m ? loadMine() : undefined));
  }, []);

  const festivalName = (id: string) => mine?.festivals.find((g) => g.festival.id === id)?.festival.name ?? "Festival";
  const clips = (mine?.festivals ?? []).flatMap((g) => g.submissions.flatMap((s) => s.media));
  const videos = mine?.credited_videos ?? [];

  const onPhoto = async (file: File) => {
    setBusy(true);
    try {
      useMe.setState({ me: await uploadAvatar(file), status: "ready" });
    } catch {
      setMsg("Couldn't save the photo");
    } finally {
      setBusy(false);
    }
  };

  const removeClips = async () => {
    if (!window.confirm("Remove all clips you sent? Videos that are already out stay as they are.")) return;
    setBusy(true);
    try {
      await api("/api/me/media", { method: "DELETE" });
      await loadMine();
      setMsg("Your clips were removed.");
    } catch {
      setMsg("Couldn't remove your clips. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    if (!window.confirm("Delete your account and all your clips? This can't be undone.")) return;
    setBusy(true);
    try {
      // Demo mode: the account is only the profile in this browser, which logging out removes.
      if (!isDemoMode()) await api("/api/me", { method: "DELETE" });
      await logOut(welcomeHref());
    } catch {
      setMsg("Couldn't delete your account. Try again.");
      setBusy(false);
    }
  };

  if (status === "unconfigured") {
    return <p className="mt-20 text-center text-[15px] text-[#8A8A8A]">Profiles need the database. Supabase is not configured yet.</p>;
  }

  if (!me) {
    // Loading, or signed out and on the way to /login: show no one's data meanwhile.
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-[22px] px-4 pb-10 pt-[var(--top)]" aria-busy="true">
        <AuthGate signedOut="login" />
        <ScreenHeader back="/" title="Profile" />
        {status === "error" ? (
          <p className="mt-10 text-center text-[15px] text-[#8A8A8A]">Couldn&apos;t load your profile. Check your connection and try again.</p>
        ) : (
          <div className="mx-auto mt-2 h-[104px] w-[104px] rounded-full bg-[#141414]" />
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-[22px] px-4 pb-10 pt-[var(--top)]">
      <AuthGate signedOut="login" />
      <ScreenHeader
        back="/"
        title="Profile"
        right={
          <Link href="/me/settings" aria-label="Settings" className={SQUARE_BTN}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </Link>
        }
      />

      <div className="flex flex-col items-center gap-3">
        <AvatarButton
          url={me.avatar_url}
          name={me.display_name}
          size={104}
          badge={34}
          busy={busy}
          onPick={() => libraryRef.current?.click()}
          avatarClassName="border border-[#2A2A2A]"
        />
        <div className="text-2xl font-bold">{me?.display_name || "No name yet"}</div>
        <div className="text-[13px] text-[#8A8A8A]">
          In {videos.length} video{videos.length === 1 ? "" : "s"} · {clips.length} clip{clips.length === 1 ? "" : "s"} sent
        </div>
      </div>

      <ProfileFields />

      <section className="flex flex-col gap-2.5">
        <div className={LABEL}>YOUR VIDEOS</div>
        {mine === null ? (
          <div className="h-[86px] rounded-2xl border border-[#1F1F1F] bg-[#0C0C0C]" />
        ) : videos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#2A2A2A] p-4 text-sm text-[#8A8A8A]">
            No videos with your clips yet. We&apos;ll email you when one is out.
          </div>
        ) : (
          videos.map((v) => (
            <Link key={v.id} href={`/v/${v.id}`} className="flex items-center gap-3 rounded-2xl border border-[#1F1F1F] bg-[#0C0C0C] p-2.5">
              <span className="h-16 w-12 shrink-0 overflow-hidden rounded-[10px] bg-[#141414]">
                {v.thumbnail_url ? <img src={v.thumbnail_url} alt="" className="h-full w-full object-cover" /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">
                  {festivalName(v.festival_id)} · {v.kind === "reel" ? "Reel" : "Aftermovie"}
                </span>
                <span className="block text-[13px] text-[#8A8A8A]">
                  You&apos;re in the credits{v.duration_s ? ` · ${formatDuration(v.duration_s)}` : ""}
                </span>
              </span>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A8A8A" strokeWidth="2.2" strokeLinecap="round">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </Link>
          ))
        )}
      </section>

      <section className="flex flex-col gap-2.5">
        <div className={LABEL}>CLIPS YOU SENT</div>
        {mine !== null && clips.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-[#2A2A2A] p-4 text-sm text-[#8A8A8A]">
            <span>Nothing sent yet. Pick a festival and film something.</span>
            <Link
              href="/"
              className="flex h-11 items-center gap-1.5 rounded-full bg-white px-5 text-sm font-semibold text-black focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
            >
              Browse festivals
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-1.5">
            {clips.slice(0, clips.length > 8 ? 7 : 8).map((c) => (
              <span key={c.id} className="h-[90px] overflow-hidden rounded-[10px] bg-[#141414]">
                {c.type === "video" ? (
                  <video src={`${c.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                ) : (
                  <img src={c.url} alt="" className="h-full w-full object-cover" />
                )}
              </span>
            ))}
            {clips.length > 8 ? (
              <span className="flex h-[90px] items-center justify-center rounded-[10px] bg-[#141414] text-[13px] text-[#8A8A8A]">
                +{clips.length - 7}
              </span>
            ) : null}
          </div>
        )}
      </section>

      {msg ? <div className="text-center text-sm text-[#BDBDBD]">{msg}</div> : null}

      <div className="mt-auto flex flex-col gap-1 text-center">
        <button type="button" disabled={busy} onClick={removeClips} className="p-2.5 text-sm text-[#BDBDBD]">
          Remove my clips from future videos
        </button>
        <button type="button" disabled={busy} onClick={deleteAccount} className="p-2.5 text-sm text-[#FF6F66]">
          Delete my account
        </button>
      </div>
      <AvatarInputs libraryRef={libraryRef} onFile={onPhoto} />
    </div>
  );
}
