"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { errorText } from "@/lib/client/api";
import { confirmMatches, deleteWarning } from "@/lib/client/delete-festival";
import { deleteFestival } from "@/lib/client/org-festival";
import { BTN, ERROR_TEXT, INPUT } from "../styles";
import { CloseIcon } from "./icons";

const BTN_DANGER =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#FF6F66] bg-[#FF6F66] px-4 text-sm font-semibold text-black transition-opacity disabled:cursor-not-allowed disabled:opacity-40";

/**
 * Settings → Delete festival (spec 05, added 12 Dec): type the festival name to confirm, then
 * DELETE /api/festivals/:id and go back to /org. Centered on desktop, bottom sheet on phone.
 */
export function DeleteFestivalDialog({
  festivalId,
  name,
  clips,
  videos,
  onClose,
}: {
  festivalId: string;
  name: string;
  clips: number;
  videos: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const ok = confirmMatches(typed, name);

  const close = () => {
    if (!busyRef.current) onClose();
  };

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busyRef.current) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const remove = async () => {
    if (!ok || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await deleteFestival(festivalId);
      router.replace("/org");
      router.refresh();
    } catch (err) {
      busyRef.current = false;
      setBusy(false);
      setError(errorText(err, "Couldn't delete the festival. Try again."));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 md:items-center md:p-5" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-festival-title"
        aria-describedby="delete-festival-warning"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-[480px] flex-col gap-5 overflow-y-auto rounded-t-[26px] border border-[#2A2A2A] bg-[#0C0C0C] px-4 pb-[max(32px,calc(var(--safe-bottom)+16px))] pt-3 outline-none md:rounded-[22px] md:p-6"
      >
        <span aria-hidden="true" className="h-[5px] w-10 self-center rounded-[3px] bg-[#3A3A3A] md:hidden" />
        <div className="flex items-start justify-between gap-4">
          <h2 id="delete-festival-title" className="m-0 min-w-0 break-words text-2xl font-bold">
            Delete {name}?
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={close}
            disabled={busy}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1A1A1A] text-white disabled:opacity-40"
          >
            <CloseIcon />
          </button>
        </div>
        <p id="delete-festival-warning" className="m-0 text-[15px] leading-relaxed text-[#BDBDBD]">
          {deleteWarning(clips, videos)}
        </p>
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            void remove();
          }}
        >
          <label className="flex flex-col gap-2 text-[13px] text-[#9A9A9A]">
            <span>
              Type <span className="font-semibold text-white">{name}</span> to confirm
            </span>
            <input
              ref={inputRef}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={busy}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className={INPUT}
            />
          </label>
          {error ? (
            <p role="alert" className={`m-0 ${ERROR_TEXT}`}>
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={close} disabled={busy} className={BTN}>
              Cancel
            </button>
            <button type="submit" disabled={!ok || busy} className={BTN_DANGER}>
              {busy ? "Deleting…" : "Delete festival"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
