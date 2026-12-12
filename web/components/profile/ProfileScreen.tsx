"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CreditedVideo, MySubmissionGroup, MyVideo } from "@/lib/data/me";
import { api } from "@/lib/client/api";
import { uploadAvatar } from "@/lib/client/avatar";
import { useMe } from "@/lib/client/me";
import { profileLists, type ProfileTab } from "@/lib/client/profile-tabs";
import { isDemoMode } from "@/lib/demo/festivals";
import { Avatar } from "./Avatar";
import { AvatarInputs } from "./AvatarInputs";
import { ExploreFestivalsLink } from "./ExploreFestivalsLink";
import { MyVideoList } from "./MyVideoList";
import { ProfileFields } from "./ProfileFields";
import { ProfileTabs } from "./ProfileTabs";
import { ScreenHeader, SQUARE_BTN } from "./ScreenHeader";

type Mine = { festivals: MySubmissionGroup[]; credited_videos: CreditedVideo[]; videos: MyVideo[] };

const NONE: Mine = { festivals: [], credited_videos: [], videos: [] };
const EMPTY_TAB = "rounded-2xl border border-dashed border-[#2A2A2A] p-4 text-sm text-[#8A8A8A]";

/** /me (FanProfile): photo + name, notify email, "You're in" (videos) / "Sent" (clips) tabs, remove clips. */
export function ProfileScreen() {
  const me = useMe((s) => s.me);
  const status = useMe((s) => s.status);
  const [mine, setMine] = useState<Mine | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [picked, setPicked] = useState<ProfileTab | null>(null);
  const libraryRef = useRef<HTMLInputElement>(null);

  const loadMine = () =>
    // Demo mode has no database: nothing was really sent, so don't ask the server (it would answer 500).
    (isDemoMode() ? Promise.resolve<Mine>(NONE) : api<Mine>("/api/me/submissions"))
      .then((m) => setMine({ ...NONE, ...m }))
      .catch(() => setMine(NONE));

  useEffect(() => {
    void useMe
      .getState()
      .load()
      .then((m) => (m ? loadMine() : undefined));
  }, []);

  const clips = (mine?.festivals ?? []).flatMap((g) => g.submissions.flatMap((s) => s.media));
  const videos = mine?.videos ?? [];
  const lists = profileLists(mine && { videos: videos.length, clips: clips.length }, picked);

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

  if (status === "unconfigured") {
    return <p className="mt-20 text-center text-[15px] text-[#8A8A8A]">Profiles need the database. Supabase is not configured yet.</p>;
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-[22px] px-4 pb-10 pt-[var(--top)]">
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
        <div className="relative">
          <Avatar url={me?.avatar_url} name={me?.display_name} size={104} className="border border-[#2A2A2A]" />
          <button
            type="button"
            aria-label="Change photo"
            disabled={busy}
            onClick={() => libraryRef.current?.click()}
            className="absolute -bottom-1 -right-1 flex h-[34px] w-[34px] items-center justify-center rounded-full border-[3px] border-black bg-white"
          >
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
          </button>
        </div>
        <div className="text-2xl font-bold">{me?.display_name || "No name yet"}</div>
        <div className="text-[13px] text-[#8A8A8A]">
          In {videos.length} video{videos.length === 1 ? "" : "s"} · {clips.length} clip{clips.length === 1 ? "" : "s"} sent
        </div>
      </div>

      <ProfileFields />

      {lists.kind === "loading" ? (
        <div className="flex flex-col gap-2.5" aria-hidden="true">
          <div className="h-12 rounded-[14px] border border-[#1F1F1F] bg-[#0C0C0C]" />
          <div className="h-[86px] rounded-2xl border border-[#1F1F1F] bg-[#0C0C0C]" />
        </div>
      ) : lists.kind === "empty" ? (
        <section className="flex flex-col items-center gap-4 rounded-[20px] border border-dashed border-[#2A2A2A] px-5 py-7 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-[14px] border border-[#2A2A2A] bg-[#141414]">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="6" width="13" height="12" rx="2.5" />
              <path d="M16 10.5l5-3v9l-5-3" />
            </svg>
          </span>
          <span className="flex flex-col gap-1">
            <span className="text-[17px] font-semibold text-white">No clips or videos yet</span>
            <span className="text-sm text-[#8A8A8A]">Pick a festival and film something. Videos made with your clips show up here.</span>
          </span>
          <ExploreFestivalsLink className="w-full" />
        </section>
      ) : (
        <section className="flex flex-col gap-3">
          <ProfileTabs tab={lists.tab} counts={{ videos: videos.length, clips: clips.length }} onPick={setPicked} />
          <div id="profile-panel" role="tabpanel" aria-labelledby={`profile-tab-${lists.tab}`}>
            {lists.tab === "in" ? (
              videos.length === 0 ? (
                <div className={EMPTY_TAB}>No videos with your clips yet. We&apos;ll email you when one is out.</div>
              ) : (
                <MyVideoList videos={videos} />
              )
            ) : clips.length === 0 ? (
              <div className={`${EMPTY_TAB} flex flex-col items-start gap-3`}>
                <span>No clips here right now. Film something at your next festival.</span>
                <ExploreFestivalsLink variant="secondary" />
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
          </div>
        </section>
      )}

      {msg ? <div className="text-center text-sm text-[#BDBDBD]">{msg}</div> : null}

      <div className="mt-auto flex flex-col gap-1 text-center">
        <button type="button" disabled={busy} onClick={removeClips} className="p-2.5 text-sm text-[#BDBDBD]">
          Remove my clips from future videos
        </button>
      </div>
      <AvatarInputs libraryRef={libraryRef} onFile={onPhoto} />
    </div>
  );
}
