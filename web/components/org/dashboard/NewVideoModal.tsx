"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import {
  EXTRAS,
  FORMATS,
  QUESTIONS,
  STEPS,
  VIBES,
  aspectOf,
  buildJobRequest,
  canAdvance,
  currentStep,
  dayOptions,
  initialWizard,
  lengthOptions,
  summaryRows,
  wizardReducer,
} from "@/lib/client/video-wizard";
import { ApiClientError, errorText } from "@/lib/client/api";
import { formatCount } from "@/lib/client/media-filter";
import { BTN, BTN_WHITE, ERROR_TEXT } from "../styles";
import { CloseIcon } from "./icons";
import { AspectIcon, WizardOption } from "./WizardOption";

/**
 * "New video" (spec 05): six steps, one question per screen, big cards, progress bar.
 * Generate posts { kind, options } to /api/festivals/:id/video-jobs. Centered on desktop, bottom sheet on phone.
 */
export function NewVideoModal({
  startsOn,
  endsOn,
  clips,
  contributors,
  onClose,
  onCreate,
}: {
  startsOn: string;
  endsOn: string;
  clips: number;
  contributors: number;
  onClose: () => void;
  onCreate: (body: ReturnType<typeof buildJobRequest>) => Promise<void>;
}) {
  const [s, dispatch] = useReducer(wizardReducer, undefined, initialWizard);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const step = currentStep(s);
  const last = step === "summary";
  const q = QUESTIONS[step];

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      await onCreate(buildJobRequest(s));
    } catch (err) {
      setBusy(false);
      setError(
        err instanceof ApiClientError && err.status === 400
          ? "There are no clips to cut yet. Share your festival link first."
          : errorText(err, "Couldn't start the video. Try again."),
      );
    }
  };

  const options = (() => {
    switch (step) {
      case "format":
        return FORMATS.map((f) => (
          <WizardOption
            key={f.value}
            label={f.label}
            sub={f.sub}
            on={s.format === f.value}
            icon={<AspectIcon aspect={aspectOf(f.value)} />}
            onPick={() => dispatch({ type: "format", format: f.value })}
          />
        ));
      case "days":
        return dayOptions(startsOn, endsOn).map((d) => (
          <WizardOption key={d.value} label={d.label} sub={d.sub} on={s.days.includes(d.value)} onPick={() => dispatch({ type: "day", day: d.value })} />
        ));
      case "length":
        return lengthOptions(s.format).map((l) => (
          <WizardOption key={l.value} label={l.label} sub={l.sub} on={s.lengthS === l.value} onPick={() => dispatch({ type: "length", lengthS: l.value })} />
        ));
      case "vibe":
        return VIBES.map((v) => (
          <WizardOption key={v.value} label={v.label} sub={v.sub} on={s.vibe === v.value} onPick={() => dispatch({ type: "vibe", vibe: v.value })} />
        ));
      case "extras":
        return EXTRAS.map((x) => (
          <WizardOption key={x.value} label={x.label} sub={x.sub} on={s.extras[x.value]} onPick={() => dispatch({ type: "extra", extra: x.value })} />
        ));
      default:
        return null;
    }
  })();

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 md:items-center md:p-5" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-video-q"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-[600px] flex-col gap-5 overflow-y-auto rounded-t-[26px] border border-[#2A2A2A] bg-[#0C0C0C] px-4 pb-[max(32px,calc(var(--safe-bottom)+16px))] pt-3 outline-none md:gap-[22px] md:rounded-[22px] md:p-6"
      >
        <span aria-hidden="true" className="h-[5px] w-10 self-center rounded-[3px] bg-[#3A3A3A] md:hidden" />
        <div className="flex items-center justify-between">
          <div className="text-[13px] font-semibold text-[#8A8A8A]">
            NEW VIDEO · STEP {s.step + 1} OF {STEPS.length}
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1A1A1A] text-white"
          >
            <CloseIcon />
          </button>
        </div>
        <div className="h-1 rounded-sm bg-[#1F1F1F]">
          <div className="h-1 rounded-sm bg-white transition-[width] duration-200" style={{ width: `${Math.round(((s.step + 1) / STEPS.length) * 100)}%` }} />
        </div>
        <div>
          <h2 id="new-video-q" className="m-0 text-2xl font-bold md:text-[28px]">
            {q.q}
          </h2>
          <div className="mt-1.5 text-sm text-[#8A8A8A]">{q.hint(s)}</div>
        </div>

        {last ? (
          <div className="overflow-hidden rounded-2xl border border-[#1F1F1F]">
            {summaryRows(s).map((r) => (
              <div key={r.k} className="flex justify-between gap-4 border-b border-[#1A1A1A] px-4 py-3.5 text-[15px]">
                <span className="text-[#8A8A8A]">{r.k}</span>
                <span className="text-right font-semibold">{r.v}</span>
              </div>
            ))}
            <div className="px-4 py-3.5 text-[13px] text-[#8A8A8A]">
              Uses {formatCount(clips)} clip{clips === 1 ? "" : "s"} from {formatCount(contributors)}{" "}
              {contributors === 1 ? "person" : "people"} · ready in a few minutes
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))]">{options}</div>
        )}

        {error ? (
          <p role="alert" className={`m-0 ${ERROR_TEXT}`}>
            {error}
          </p>
        ) : null}

        <div className="flex justify-between gap-2.5">
          <button
            type="button"
            onClick={() => dispatch({ type: "back" })}
            className={BTN}
            style={{ visibility: s.step > 0 ? "visible" : "hidden" }}
          >
            Back
          </button>
          <button
            type="button"
            disabled={busy || !canAdvance(s)}
            onClick={() => (last ? generate() : dispatch({ type: "next" }))}
            className={`${BTN_WHITE} px-[22px]`}
          >
            {last ? (busy ? "Starting…" : "Generate") : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
