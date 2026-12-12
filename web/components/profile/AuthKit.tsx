"use client";

import { useId, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type Ref } from "react";

// Shared pieces of the sign-up / log-in screens (V2SignUp.dc.html look): crowd-photo hero fading to black,
// CROWDCUT wordmark, 54 px fields (radius 16, #141414, border #2A2A2A), white button. Inputs are 16 px so
// iOS doesn't zoom; the form sits in normal flow at the bottom (no fixed positioning), so opening the
// keyboard scrolls the page instead of making it jump.

export const PRIMARY =
  "flex h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl bg-white text-base font-bold text-black disabled:opacity-40";
export const SECONDARY =
  "flex h-[54px] w-full items-center justify-center rounded-2xl border border-[#2A2A2A] bg-[#141414] text-base font-semibold text-white disabled:opacity-40";
export const QUIET = "p-2 text-center text-[15px] font-semibold text-[#8A8A8A] disabled:opacity-40";
const FIELD =
  "h-[54px] w-full rounded-2xl border bg-[#141414] px-[18px] text-base font-normal tracking-normal text-white outline-none placeholder:text-[#8A8A8A] focus:border-[#5A5A5A]";
const LABEL = "flex flex-col gap-2 text-xs font-semibold tracking-[0.12em] text-[#8A8A8A]";

export function Arrow() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** Hero screen: photo (with the mockup's 0.3 tint and fade), wordmark, and the content at the bottom. */
export function AuthHero({ heroUrl, top, children }: { heroUrl: string | null; top?: ReactNode; children?: ReactNode }) {
  return (
    <div className="relative mx-auto min-h-dvh w-full max-w-[560px] overflow-hidden bg-black text-white">
      <div className="absolute inset-x-0 top-0 h-[480px] overflow-hidden bg-black">
        {heroUrl ? (
          <img src={heroUrl} alt="A festival crowd" className="h-full w-full object-cover" style={{ objectPosition: "50% 100%" }} />
        ) : null}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.35) 62%, rgba(0,0,0,0.8) 78%, #000 92%), rgba(0,0,0,0.3)",
          }}
        />
      </div>
      {top}
      <div className="absolute left-6 top-[calc(var(--top)+16px)] text-xl font-bold uppercase tracking-[0.04em]">CROWDCUT</div>
      <div className="relative flex min-h-dvh flex-col justify-end px-5 pb-[max(34px,calc(var(--safe-bottom)+16px))] pt-[200px]">
        {children}
      </div>
    </div>
  );
}

/** Plain step screen (who are you, photo): black, progress bars on top, content from the top. */
export function StepScreen({ top, children }: { top?: ReactNode; children: ReactNode }) {
  return (
    <div className="relative mx-auto min-h-dvh w-full max-w-[560px] overflow-hidden bg-black text-white">
      {top}
      <div className="relative flex min-h-dvh flex-col px-5 pb-[max(34px,calc(var(--safe-bottom)+16px))] pt-[calc(var(--top)+50px)]">
        {children}
      </div>
    </div>
  );
}

/** Thin progress bars under the status bar: `done` of `total` filled. */
export function StepBars({ done, total }: { done: number; total: number }) {
  return (
    <div className="absolute inset-x-5 top-[var(--top)] z-10 flex gap-1.5" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className="h-[3px] flex-1 rounded-sm" style={{ background: i < done ? "#FFFFFF" : "#1F1F1F" }} />
      ))}
    </div>
  );
}

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  label: string;
  value: string;
  onValue: (v: string) => void;
  error?: string;
  inputRef?: Ref<HTMLInputElement>;
  /** Enter moves here instead of submitting (keyboards show "next"). */
  onNext?: () => void;
};

function enterToNext(onNext?: () => void) {
  return (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && onNext && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onNext();
    }
  };
}

export function TextField({ label, value, onValue, error, inputRef, onNext, id, ...rest }: FieldProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const errId = `${inputId}-error`;
  return (
    <div className={LABEL}>
      <label htmlFor={inputId}>{label}</label>
      <input
        {...rest}
        id={inputId}
        ref={inputRef}
        value={value}
        onChange={(e) => onValue(e.currentTarget.value)}
        onKeyDown={enterToNext(onNext)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errId : undefined}
        className={`${FIELD} ${error ? "border-[#FF6F66]" : "border-[#2A2A2A]"}`}
      />
      {error ? (
        <span id={errId} className="text-[13px] font-normal tracking-normal text-[#FF6F66]">
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** Password with a Show / Hide toggle (the value never leaves this field except into the submit handler). */
export function PasswordField({
  label = "PASSWORD",
  value,
  onValue,
  error,
  inputRef,
  autoComplete,
  placeholder,
  enterKeyHint = "go",
  after,
}: {
  label?: string;
  value: string;
  onValue: (v: string) => void;
  error?: string;
  inputRef?: Ref<HTMLInputElement>;
  autoComplete: "new-password" | "current-password";
  placeholder?: string;
  enterKeyHint?: "go" | "done" | "next";
  after?: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const inputId = useId();
  const errId = `${inputId}-error`;
  return (
    <div className={LABEL}>
      <span className="flex items-end justify-between gap-3">
        <label htmlFor={inputId}>{label}</label>
        {after}
      </span>
      <span className="relative block">
        <input
          id={inputId}
          ref={inputRef}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint={enterKeyHint}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onValue(e.currentTarget.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errId : undefined}
          className={`${FIELD} pr-[76px] ${error ? "border-[#FF6F66]" : "border-[#2A2A2A]"}`}
        />
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          aria-pressed={shown}
          aria-label={shown ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-1.5 my-auto h-10 rounded-xl px-3 text-[13px] font-semibold tracking-normal text-[#BDBDBD] focus-visible:outline-2 focus-visible:outline-white"
        >
          {shown ? "Hide" : "Show"}
        </button>
      </span>
      {error ? (
        <span id={errId} className="text-[13px] font-normal tracking-normal text-[#FF6F66]">
          {error}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Form-level message, always in the DOM so screen readers announce changes (aria-live). `srOnly` for
 * messages already shown under a field (announced once, not printed twice).
 */
export function FormNote({ tone = "error", srOnly = false, children }: { tone?: "error" | "info"; srOnly?: boolean; children?: ReactNode }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={`text-center text-sm ${srOnly ? "sr-only" : ""} ${tone === "error" ? "text-[#FF6F66]" : "text-[#BDBDBD]"}`}
    >
      {children}
    </div>
  );
}
