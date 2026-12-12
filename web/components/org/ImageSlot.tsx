"use client";

import { useEffect, useRef, useState } from "react";
import { errorText } from "@/lib/client/api";
import { LISTING_IMAGE_TYPES, uploadListingImage } from "@/lib/client/cover-upload";
import { ERROR_TEXT } from "./styles";

/**
 * Cover or logo picker (OrgCreate): shows the current image, uploads a new one straight to Storage
 * and reports the new path. The parent saves the path with the listing.
 */
export function ImageSlot({
  kind,
  label,
  currentUrl,
  onUploaded,
  onBusy,
}: {
  kind: "cover" | "logo";
  label: string;
  currentUrl: string | null;
  onUploaded: (path: string, localUrl: string) => void;
  onBusy?: (busy: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    onBusy?.(true);
    const local = URL.createObjectURL(file);
    setPreview(local);
    try {
      const { path } = await uploadListingImage(kind, file);
      onUploaded(path, local);
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error && err.message.startsWith("Use a") ? err.message : errorText(err, "Upload failed. Try again."));
    } finally {
      setBusy(false);
      onBusy?.(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const shown = preview ?? currentUrl;
  return (
    <div className="flex min-w-0 flex-col gap-2 text-[13px] text-[#9A9A9A]">
      <span>
        {label}
        {kind === "logo" ? <span className="text-[#6A6A6A]"> (optional)</span> : null}
      </span>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        aria-label={shown ? `Replace ${label.toLowerCase()}` : `Upload ${label.toLowerCase()}`}
        className="relative flex h-[120px] items-center justify-center overflow-hidden rounded-[14px] border border-[#2A2A2A] bg-[#141414] text-white hover:border-[#4A4A4A]"
      >
        {shown ? (
          <img
            src={shown}
            alt=""
            className={kind === "cover" ? "h-full w-full object-cover" : "max-h-[70px] max-w-[80%] object-contain"}
          />
        ) : (
          <span className="flex flex-col items-center gap-1.5 text-[13px] text-[#8A8A8A]">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
            {kind === "cover" ? "Add a cover photo" : "Add your logo"}
          </span>
        )}
        {shown ? (
          <span className="absolute bottom-2 right-2 rounded-lg bg-black/75 px-2.5 py-1.5 text-xs font-semibold">
            {busy ? "Uploading…" : "Replace"}
          </span>
        ) : null}
      </button>
      {error ? <span className={ERROR_TEXT}>{error}</span> : null}
      <input
        ref={inputRef}
        type="file"
        accept={LISTING_IMAGE_TYPES.join(",")}
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
    </div>
  );
}
