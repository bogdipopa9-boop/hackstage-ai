"use client";

import { useRef, useState, type Ref } from "react";
import { DISPLAY_NAME_MAX } from "@/lib/limits";
import { uploadAvatar } from "@/lib/client/avatar";
import { useMe } from "@/lib/client/me";
import { Avatar } from "@/components/profile/Avatar";
import { AvatarInputs } from "@/components/profile/AvatarInputs";

const CHIP = "h-9 rounded-fest-pill border border-white/20 bg-white/10 px-3.5 text-[13px] font-bold";

/** Credit row on submit: avatar (selfie or library) + name shown in the end credits. */
export function CreditRow({
  name,
  onName,
  nameRef,
  nameError,
}: {
  name: string;
  onName: (v: string) => void;
  nameRef: Ref<HTMLInputElement>;
  nameError: boolean;
}) {
  const me = useMe((s) => s.me);
  const selfieRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const next = await uploadAvatar(file);
      useMe.setState({ me: next, status: "ready" });
    } catch {
      setError("Couldn't save the photo. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="text-[13px] font-extrabold uppercase tracking-[0.02em] text-white/60">Name in the credits</div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={me?.avatar_url ? "Change photo" : "Add a photo"}
          onClick={() => libraryRef.current?.click()}
          className="relative shrink-0"
          disabled={busy}
        >
          <Avatar url={me?.avatar_url} name={name} size={56} style={{ boxShadow: "0 0 0 2px var(--c-primary)" }} />
          <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-black bg-white">
            <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
          </span>
        </button>
        <input
          ref={nameRef}
          value={name}
          onChange={(e) => onName(e.currentTarget.value)}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="name"
          placeholder="Your name"
          aria-label="Your name in the credits"
          aria-invalid={nameError}
          className="h-[54px] min-w-0 flex-1 rounded-fest-pill border bg-white/5 px-[18px] text-[17px] font-bold text-white outline-none placeholder:text-white/40"
          style={{ borderColor: nameError ? "#FF6F66" : "rgba(255,255,255,0.15)" }}
        />
      </div>
      {!me?.avatar_url ? (
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => selfieRef.current?.click()} className={CHIP}>
            Take a selfie
          </button>
          <button type="button" disabled={busy} onClick={() => libraryRef.current?.click()} className={CHIP}>
            From library
          </button>
        </div>
      ) : null}
      {busy ? <div className="text-[13px] text-white/60">Saving photo…</div> : null}
      {error ? <div className="text-[13px] text-[#FF6F66]">{error}</div> : null}
      {nameError ? <div className="text-[13px] text-[#FF6F66]">Add your name so it can roll in the credits.</div> : null}
      <AvatarInputs selfieRef={selfieRef} libraryRef={libraryRef} onFile={onFile} />
    </div>
  );
}
