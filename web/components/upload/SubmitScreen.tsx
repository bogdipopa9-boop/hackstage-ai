"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { consentText, MAX_FILES_PER_SUBMISSION, MAX_VIDEO_SECONDS } from "@/lib/limits";
import { applyCountLimit, issueSummary, itemTrim, useMediaStore, type MediaItem } from "@/lib/client/media-store";
import { useMe } from "@/lib/client/me";
import { browserClient } from "@/lib/client/session";
import { isDemoMode } from "@/lib/demo/festivals";
import { useUploads } from "@/lib/client/upload";
import { clips } from "@/lib/client/format";
import { useFestival } from "@/components/festival/FestivalProvider";
import { FestTitle } from "@/components/festival/FestTitle";
import { BackIcon, RoundButton } from "@/components/festival/RoundButton";
import { ConsentCheck } from "./ConsentCheck";
import { CreditRow } from "./CreditRow";
import { MediaInput } from "./MediaInput";
import { MediaTile } from "./MediaTile";
import { OverLimitBanner } from "./OverLimitBanner";

/** Seconds the trim keeps (the whole clip when untrimmed). */
const keptLength = (it: MediaItem) => {
  const t = itemTrim(it);
  return t.end - t.start;
};

/** /f/[slug]/submit (spec 07): thumbnails, Add more, credit row, consent, "Submit N clips". */
export function SubmitScreen() {
  const router = useRouter();
  const { festival } = useFestival();
  const home = `/f/${festival.slug}`;
  const rawItems = useMediaStore((s) => s.items);
  const processing = useMediaStore((s) => s.processing);
  const items = applyCountLimit(rawItems);
  const valid = items.filter((i) => !i.issue);
  const summary = issueSummary(items);
  const me = useMe((s) => s.me);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const name = nameDraft ?? me?.display_name ?? "";
  const [consent, setConsent] = useState(false);
  const [nameError, setNameError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const consentCopy = consentText(festival.name);

  useEffect(() => {
    useMediaStore.getState().selectFestival(festival.slug);
    void useMe.getState().load();
  }, [festival.slug]);

  const submit = async () => {
    setError(null);
    if (!valid.length) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError(true);
      nameRef.current?.focus();
      return;
    }
    if (!consent) {
      setError("Tick the box to say it's OK to use your clips.");
      return;
    }
    if (!browserClient() && !isDemoMode()) {
      setError("Uploads are not available: Supabase is not configured.");
      return;
    }
    setBusy(true);
    try {
      if (trimmed !== (me?.display_name ?? "")) await useMe.getState().save({ display_name: trimmed });
      const keep = new Set(valid.map((v) => v.id));
      const taken = useMediaStore.getState().take();
      taken.filter((t) => !keep.has(t.id)).forEach((t) => URL.revokeObjectURL(t.url));
      useUploads.getState().start({
        slug: festival.slug,
        festivalId: festival.id,
        consentText: consentCopy,
        items: taken.filter((t) => keep.has(t.id)),
      });
      router.push(`${home}/done`);
    } catch {
      setError("Couldn't save your name. Check your connection and try again.");
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col bg-black px-5 pb-10 pt-[54px] text-white">
      <div className="flex items-center gap-3">
        <RoundButton href={rawItems.length ? `${home}/review` : home} label="Back">
          <BackIcon />
        </RoundButton>
      </div>
      <FestTitle text="Your" accent="clips" className="mt-5 text-[50px]" />

      {summary ? (
        <div className="mt-4">
          <OverLimitBanner text={summary} />
        </div>
      ) : null}

      <div className="mt-[18px] grid grid-cols-3 gap-2">
        {items.map((it) => (
          <MediaTile
            key={it.id}
            url={it.url}
            type={it.type}
            duration={it.type === "video" && it.duration ? keptLength(it) : it.duration}
            issue={it.issue}
            onRemove={() => useMediaStore.getState().remove(it.id)}
          />
        ))}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={processing}
          className="flex h-[150px] flex-col items-center justify-center gap-2 rounded-fest-v2 border-2 border-dashed border-fest-primary text-[13px] font-bold text-fest-primary"
        >
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
            <path d="M12 4.5v15M4.5 12h15" />
          </svg>
          {processing ? "Adding…" : "Add more"}
        </button>
      </div>
      <div className="mt-3.5 text-[13px] text-white/55">
        Max {MAX_VIDEO_SECONDS} s per video · {MAX_FILES_PER_SUBMISSION} files per send
      </div>

      <div className="mt-7">
        <CreditRow
          name={name}
          onName={(v) => {
            setNameDraft(v);
            if (v.trim()) setNameError(false);
          }}
          nameRef={nameRef}
          nameError={nameError}
        />
      </div>

      <div className="mt-6">
        <ConsentCheck text={consentCopy} checked={consent} onChange={setConsent} />
      </div>

      <div className="mt-auto flex flex-col gap-3 pt-8">
        {error ? <div className="text-center text-sm text-[#FF6F66]">{error}</div> : null}
        <button
          type="button"
          onClick={submit}
          disabled={busy || processing || valid.length === 0}
          className="h-[52px] rounded-fest-pill bg-fest-primary text-sm font-extrabold uppercase tracking-[0.05em] text-fest-on-primary disabled:opacity-40"
        >
          {valid.length ? `Submit ${clips(valid.length)}` : "Add a clip to send"}
        </button>
        {summary ? (
          <button
            type="button"
            onClick={() => useMediaStore.getState().removeInvalid()}
            className="p-2 text-[15px] font-semibold text-white/75"
          >
            Remove the ones over the limit
          </button>
        ) : null}
      </div>

      <MediaInput inputRef={inputRef} onFiles={(files) => void useMediaStore.getState().addFiles(files)} />
    </div>
  );
}
