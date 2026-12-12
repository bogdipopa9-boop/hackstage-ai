"use client";

import { useEffect, useRef, useState } from "react";
import { errorText } from "@/lib/client/api";
import type { LogoSlotHint } from "@/lib/client/brand-preview";
import { LISTING_IMAGE_TYPES, uploadListingImage } from "@/lib/client/cover-upload";
import { ERROR_TEXT } from "./styles";

/**
 * Cover or logo picker (OrgCreate): shows the current image, uploads a new one straight to Storage
 * and reports the new path. The parent saves the path with the listing.
 *
 * Create listing also passes `hint`: while nothing is uploaded the slot shows the logo found on the
 * website (or a hint while the site is read), and after an upload `onUseFound` brings it back.
 */
export function ImageSlot({
  kind,
  label,
  currentUrl,
  onUploaded,
  onBusy,
  hint,
  onUseFound,
}: {
  kind: "cover" | "logo";
  label: string;
  currentUrl: string | null;
  onUploaded: (path: string, localUrl: string) => void;
  onBusy?: (busy: boolean) => void;
  hint?: LogoSlotHint | null;
  /** Drop the upload and go back to the found image (the parent clears the saved path). */
  onUseFound?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  // `preview`: the last uploaded file; `pending`: the file being uploaded (dropped if it fails).
  const [preview, setPreview] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const pendingRef = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  useEffect(() => () => {
    if (pendingRef.current) URL.revokeObjectURL(pendingRef.current);
  }, []);

  const onFile = async (file: File | undefined) => {
    if (!file || busy) return;
    setError(null);
    setBusy(true);
    onBusy?.(true);
    const local = URL.createObjectURL(file);
    pendingRef.current = local;
    setPending(local);
    try {
      const { path } = await uploadListingImage(kind, file);
      setPreview(local);
      onUploaded(path, local);
    } catch (err) {
      URL.revokeObjectURL(local);
      setError(err instanceof Error && err.message.startsWith("Use a") ? err.message : errorText(err, "Upload failed. Try again."));
    } finally {
      pendingRef.current = null;
      setPending(null);
      setBusy(false);
      onBusy?.(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const backToFound = () => {
    setPreview(null);
    setError(null);
    onUseFound?.();
  };

  const uploaded = pending ?? preview ?? currentUrl;
  const found = hint?.kind === "found" && hint.url !== brokenUrl ? hint : null;
  const shown = uploaded ?? found?.url ?? null;
  const showingFound = !uploaded && !!found;
  const name = label.toLowerCase();
  return (
    <div className="flex min-w-0 flex-col gap-2 text-[13px] text-[#9A9A9A]">
      <span>
        {label}
        {kind === "logo" ? <span className="text-[#6A6A6A]"> (optional)</span> : null}
      </span>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        aria-label={showingFound ? `Change ${name}` : shown ? `Replace ${name}` : `Upload ${name}`}
        className="relative flex h-[120px] items-center justify-center overflow-hidden rounded-[14px] border border-[#2A2A2A] bg-[#141414] text-white hover:border-[#4A4A4A]"
      >
        {shown ? (
          <img
            src={shown}
            alt=""
            onError={showingFound ? () => setBrokenUrl(shown) : undefined}
            className={kind === "cover" ? "h-full w-full object-cover" : "max-h-[70px] max-w-[80%] object-contain"}
          />
        ) : hint?.kind === "loading" ? (
          <span className="flex flex-col items-center gap-2 px-2 text-center text-[13px] text-[#8A8A8A]">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#3A3A3A] border-t-white" aria-hidden="true" />
            {hint.text}
          </span>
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
            {busy ? "Uploading…" : showingFound ? "Change" : "Replace"}
          </span>
        ) : null}
      </button>
      {found && showingFound ? (
        <span className="truncate text-xs text-[#6A6A6A]">{found.caption}</span>
      ) : found && uploaded && !busy && onUseFound ? (
        <button
          type="button"
          onClick={backToFound}
          className="self-start truncate text-left text-xs text-[#9A9A9A] underline underline-offset-2 hover:text-white"
        >
          {found.useLabel}
        </button>
      ) : null}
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
