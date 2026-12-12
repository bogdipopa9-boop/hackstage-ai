"use client";

import { useRef, useState } from "react";
import { errorText } from "@/lib/client/api";
import { uploadAvatar } from "@/lib/client/avatar";
import type { Me } from "@/lib/data/me";
import { OrgAvatar } from "./OrgAvatar";
import { ERROR_TEXT } from "./styles";

/** Photo or initial + "Upload a photo" (bucket avatars via signed upload, saved with PUT /api/me). */
export function AvatarPicker({
  url,
  name,
  size = 72,
  label = "Upload a photo",
  note,
  onUploaded,
}: {
  url: string | null;
  name: string;
  size?: number;
  label?: string;
  note?: string;
  onUploaded: (me: Me) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onUploaded(await uploadAvatar(file));
    } catch (err) {
      setError(errorText(err, "Couldn't upload that photo. Try another one."));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        aria-label={label}
        className="relative shrink-0 rounded-full"
      >
        <OrgAvatar url={url} name={name} size={size} />
        <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-[3px] border-black bg-[#2A2A2A]">
          <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
      </button>
      <div className="flex flex-col items-start gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="h-9 rounded-[10px] border border-[#2A2A2A] bg-[#141414] px-3.5 text-[13px] font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Uploading…" : label}
        </button>
        {error ? <span className={ERROR_TEXT}>{error}</span> : note ? <span className="text-xs text-[#6A6A6A]">{note}</span> : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic"
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
    </div>
  );
}
