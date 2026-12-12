"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DISPLAY_NAME_MAX } from "@/lib/limits";
import { uploadAvatar } from "@/lib/client/avatar";
import { useMe } from "@/lib/client/me";
import { safeNext as safePath } from "@/lib/client/safe-next";
import { Avatar } from "./Avatar";
import { AvatarInputs } from "./AvatarInputs";

const FIELD =
  "h-[54px] rounded-2xl border border-[#2A2A2A] bg-[#141414] px-[18px] text-base text-white outline-none placeholder:text-[#8A8A8A] focus:border-[#5A5A5A]";
const PRIMARY =
  "flex h-[54px] items-center justify-center gap-2.5 rounded-2xl bg-white text-base font-bold text-black disabled:opacity-40";
const CHIP = "h-10 rounded-xl border border-[#2A2A2A] bg-[#141414] px-4 text-sm font-semibold text-white";

/** Where to go after onboarding: a same-site path only (shared open-redirect guard), never /welcome again. */
function safeNext(): string {
  const n = safePath(new URLSearchParams(window.location.search).get("next"), "/");
  return n.startsWith("/welcome") ? "/" : n;
}

function Arrow() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** /welcome (Global Constraint 8): V2SignUp look, FanOnboard steps; anonymous auth, name + photo only. */
export function WelcomeFlow({ heroUrl }: { heroUrl: string | null }) {
  const router = useRouter();
  const me = useMe((s) => s.me);
  const status = useMe((s) => s.status);
  const [step, setStep] = useState<1 | 2>(1);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const name = nameDraft ?? me?.display_name ?? "";
  const [busy, setBusy] = useState<"photo" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selfieRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void useMe.getState().load();
  }, []);

  const finish = async (withName: boolean) => {
    setBusy("save");
    setError(null);
    try {
      const trimmed = name.trim();
      await useMe.getState().save(withName && trimmed ? { display_name: trimmed, onboarded: true } : { onboarded: true });
      router.replace(safeNext());
    } catch {
      setError("Couldn't save. Check your connection and try again.");
      setBusy(null);
    }
  };

  const onPhoto = async (file: File) => {
    setBusy("photo");
    setError(null);
    try {
      useMe.setState({ me: await uploadAvatar(file), status: "ready" });
    } catch {
      setError("Couldn't save the photo. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const unavailable = status === "unconfigured" || status === "error";

  return (
    <div className="relative mx-auto min-h-dvh w-full max-w-[560px] overflow-hidden bg-black text-white">
      <div className="absolute inset-x-5 top-[var(--top)] z-10 flex gap-1.5">
        <span className="h-[3px] flex-1 rounded-sm bg-white" />
        <span className="h-[3px] flex-1 rounded-sm" style={{ background: step === 2 ? "#FFFFFF" : "#1F1F1F" }} />
      </div>

      {step === 1 ? (
        <>
          <div className="absolute inset-x-0 top-0 h-[480px] overflow-hidden bg-black">
            {heroUrl ? <img src={heroUrl} alt="A festival crowd" className="h-full w-full object-cover" style={{ objectPosition: "50% 100%" }} /> : null}
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.35) 62%, rgba(0,0,0,0.8) 78%, #000 92%)",
              }}
            />
          </div>
          <div className="absolute left-6 top-[calc(var(--top)+16px)] text-xl font-bold uppercase tracking-[0.04em]">CROWDCUT</div>
          <div className="relative flex min-h-dvh flex-col justify-end gap-[18px] px-5 pb-[max(34px,calc(var(--safe-bottom)+16px))] pt-[300px]">
            <h1 className="m-0 text-[34px] font-bold leading-[1.05]">Film the festival. End up in the aftermovie.</h1>
            <div className="flex flex-col gap-2.5 text-[15px] text-[#B0B0B0]">
              <div className="flex gap-2.5"><span className="font-bold text-white">1</span>Send your clips from the festival.</div>
              <div className="flex gap-2.5"><span className="font-bold text-white">2</span>The festival cuts reels and the aftermovie.</div>
              <div className="flex gap-2.5"><span className="font-bold text-white">3</span>Your name and photo roll in the credits.</div>
            </div>
            <button type="button" className={`${PRIMARY} mt-2`} onClick={() => setStep(2)}>
              Get started
              <Arrow />
            </button>
          </div>
        </>
      ) : (
        <div className="relative flex min-h-dvh flex-col px-5 pb-[max(34px,calc(var(--safe-bottom)+16px))] pt-[calc(var(--top)+50px)]">
          <h1 className="m-0 text-[34px] font-bold leading-[1.05]">How should the credits say it?</h1>
          <p className="m-0 mt-2.5 text-[15px] text-[#8A8A8A]">This is what shows at the end of every video you&apos;re in.</p>
          <div className="mt-8 flex flex-col items-center gap-4">
            <button type="button" aria-label="Choose a photo" onClick={() => libraryRef.current?.click()} disabled={!!busy}>
              <Avatar url={me?.avatar_url} name={name} size={120} className="border border-[#2A2A2A]" />
            </button>
            <div className="flex gap-2">
              <button type="button" className={CHIP} disabled={!!busy} onClick={() => selfieRef.current?.click()}>
                Take a selfie
              </button>
              <button type="button" className={CHIP} disabled={!!busy} onClick={() => libraryRef.current?.click()}>
                Choose from library
              </button>
            </div>
            {busy === "photo" ? <div className="text-[13px] text-[#8A8A8A]">Saving photo…</div> : null}
          </div>
          <label className="mt-8 flex flex-col gap-2 text-xs font-semibold tracking-[0.12em] text-[#8A8A8A]">
            NAME
            <input
              type="text"
              autoComplete="name"
              placeholder="Your name"
              maxLength={DISPLAY_NAME_MAX}
              value={name}
              onChange={(e) => setNameDraft(e.currentTarget.value)}
              className={`${FIELD} tracking-normal`}
            />
          </label>
          <div className="mt-auto flex flex-col gap-3 pt-8">
            {error ? <div className="text-center text-sm text-[#FF6F66]">{error}</div> : null}
            {unavailable ? (
              <div className="text-center text-sm text-[#8A8A8A]">Can&apos;t reach the server right now.</div>
            ) : null}
            <button type="button" className={PRIMARY} disabled={!name.trim() || !!busy || unavailable} onClick={() => finish(true)}>
              Continue
              <Arrow />
            </button>
            <button
              type="button"
              className="p-2 text-center text-[15px] font-semibold text-[#8A8A8A]"
              disabled={!!busy || unavailable}
              onClick={() => finish(false)}
            >
              Skip for now
            </button>
          </div>
          <AvatarInputs selfieRef={selfieRef} libraryRef={libraryRef} onFile={onPhoto} />
        </div>
      )}
    </div>
  );
}
