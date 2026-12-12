"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { NAV_FORWARD, NAV_NONE } from "@/components/app/PageTransition";
import { DISPLAY_NAME_MAX } from "@/lib/limits";
import { ApiClientError } from "@/lib/client/api";
import { uploadAvatar } from "@/lib/client/avatar";
import { becomeFestival, continueAfterConfirm, resendConfirmation, setPassword as savePassword, signUpAccount } from "@/lib/client/auth";
import { useMe } from "@/lib/client/me";
import { isDemoMode } from "@/lib/demo/festivals";
import { authMessage, isPasswordProblem, type AuthAction, type AuthProblem } from "@/lib/auth/errors";
import { destinationFor, fanDestination, loginHref } from "@/lib/auth/routing";
import { fieldErrors, newPasswordSchema, signUpSchema, type FieldErrors } from "@/lib/validation/auth";
import { AuthHero, Arrow, FormNote, PasswordField, PRIMARY, QUIET, SECONDARY, StepBars, StepScreen, TextField } from "./AuthKit";
import { AvatarButton } from "./AvatarButton";
import { AvatarInputs } from "./AvatarInputs";

const CHIP = "h-10 rounded-xl border border-[#2A2A2A] bg-[#141414] px-4 text-sm font-semibold text-white disabled:opacity-40";
const CHOICE =
  "flex w-full items-center gap-4 rounded-[20px] border border-[#2A2A2A] bg-[#141414] p-[18px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50";

type Step = "account" | "confirm" | "password" | "who" | "photo" | "festival-demo";

/** How many of the three bars (account, who, photo) are filled. */
const BARS: Record<Step, number> = { account: 1, confirm: 1, password: 1, who: 2, "festival-demo": 2, photo: 3 };

/**
 * /welcome (changed 12 Dec 2026 at Razvan's request: real accounts). V2SignUp look.
 * 1. Sign up: name, email, password (or "Check your email" when the project confirms emails).
 * 2. "Who are you?": a fan ("I'm here to film") or a festival ("I run a festival").
 * 3. Fans: photo + name for the credits, then back to `next`. Festivals: /org/welcome (same session).
 * Signed-in visitors skip what they already did; `step=password` finishes an old anonymous user's upgrade.
 */
export function WelcomeFlow({ heroUrl, next, step: wanted }: { heroUrl: string | null; next: string; step: "password" | null }) {
  const router = useRouter();
  const me = useMe((s) => s.me);
  const [step, setStep] = useState<Step | null>(null);
  const [upgrade, setUpgrade] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  // In memory only, and cleared as soon as it has been used (never stored, never in the URL).
  const [password, setPassword] = useState("");
  const [creditName, setCreditName] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState<{ text: string; tone: "error" | "info"; login?: boolean; srOnly?: boolean } | null>(null);
  const [busy, setBusy] = useState<"form" | "festival" | "photo" | "save" | "resend" | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);

  // Where does this visitor start? Signed out -> the form; signed in -> the next step they still need.
  useEffect(() => {
    let alive = true;
    void useMe
      .getState()
      .load(true)
      .then((m) => {
        if (!alive) return;
        const status = useMe.getState().status;
        if (!m) {
          if (status === "error") setNote({ text: "Can't reach the server right now. Check your connection.", tone: "error" });
          setStep("account");
          return;
        }
        if (wanted === "password" && !isDemoMode()) {
          setStep("password");
          return;
        }
        if (m.kind === "festival" || m.onboarded) {
          router.replace(destinationFor(m, next), { transitionTypes: [NAV_NONE] });
          return;
        }
        setStep("who");
      });
    return () => {
      alive = false;
    };
  }, [router, next, wanted]);

  const go = (to: Step) => {
    setErrors({});
    setNote(null);
    setStep(to);
  };

  const showProblem = (problem: AuthProblem, action: AuthAction) => {
    const text = authMessage(problem, action);
    // Field problems show under the field (and are announced once); the rest above the button.
    if (isPasswordProblem(problem)) {
      setErrors({ password: text });
      passwordRef.current?.focus();
      return setNote({ text, tone: "error", srOnly: true });
    }
    if (problem === "invalid_email" || problem === "email_not_allowed") {
      setErrors({ email: text });
      emailRef.current?.focus();
      return setNote({ text, tone: "error", srOnly: true });
    }
    if (problem === "email_taken") emailRef.current?.focus();
    setNote({ text, tone: "error", login: problem === "email_taken" });
  };

  const invalid = (errs: FieldErrors) => {
    setErrors(errs);
    const first = errs.name ? nameRef : errs.email ? emailRef : passwordRef;
    first.current?.focus();
    setNote({ text: errs.name ?? errs.email ?? errs.password ?? "", tone: "error", srOnly: true });
  };

  /** Account exists and is signed in on this browser: on to "Who are you?". */
  const signedIn = async () => {
    setPassword("");
    await useMe.getState().load(true);
    setBusy(null);
    go("who");
  };

  const submitAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const parsed = signUpSchema.safeParse({ name, email, password });
    if (!parsed.success) return invalid(fieldErrors(parsed.error));
    setErrors({});
    setNote(null);
    setBusy("form");
    const res = await signUpAccount(parsed.data, next);
    if (!res.ok) {
      setBusy(null);
      return showProblem(res.problem, "signup");
    }
    if (res.outcome === "confirm_email") {
      // Keep the password in memory for "I've confirmed" (logs in / finishes the upgrade without retyping).
      setUpgrade(res.upgrade);
      setBusy(null);
      return go("confirm");
    }
    await signedIn();
  };

  const confirmed = async () => {
    const parsed = signUpSchema.safeParse({ name, email, password });
    if (!parsed.success) return go("account");
    setBusy("form");
    setNote(null);
    const res = await continueAfterConfirm(parsed.data, upgrade);
    if (!res.ok) {
      setBusy(null);
      return setNote({ text: authMessage(res.problem, "confirm"), tone: "error" });
    }
    await signedIn();
  };

  const resend = async () => {
    setBusy("resend");
    const res = await resendConfirmation(email.trim().toLowerCase(), upgrade, next);
    setBusy(null);
    setNote(res.ok ? { text: "Sent again. Check your inbox and spam folder.", tone: "info" } : { text: authMessage(res.problem, "link"), tone: "error" });
  };

  const submitPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const parsed = newPasswordSchema.safeParse({ password });
    if (!parsed.success) return invalid(fieldErrors(parsed.error));
    setBusy("form");
    setNote(null);
    const res = await savePassword(parsed.data.password);
    if (!res.ok) {
      setBusy(null);
      return showProblem(res.problem, "password");
    }
    await signedIn();
  };

  const pickFestival = async () => {
    if (isDemoMode()) return go("festival-demo");
    setBusy("festival");
    setNote(null);
    try {
      await becomeFestival();
      router.push("/org/welcome", { transitionTypes: [NAV_FORWARD] });
    } catch (err) {
      setBusy(null);
      setNote({
        text:
          err instanceof ApiClientError && err.status === 403
            ? "Festival accounts need an email sign-up. Log out and sign up again with your festival's email."
            : "Couldn't set up your festival account. Check your connection and try again.",
        tone: "error",
      });
    }
  };

  const finish = async (withName: boolean) => {
    setBusy("save");
    setNote(null);
    try {
      const trimmed = (creditName ?? me?.display_name ?? "").trim().slice(0, DISPLAY_NAME_MAX);
      await useMe.getState().save(withName && trimmed ? { display_name: trimmed, onboarded: true } : { onboarded: true });
      router.replace(fanDestination(next), { transitionTypes: [NAV_FORWARD] });
    } catch {
      setNote({ text: "Couldn't save. Check your connection and try again.", tone: "error" });
      setBusy(null);
    }
  };

  const onPhoto = async (file: File) => {
    setBusy("photo");
    setNote(null);
    try {
      useMe.setState({ me: await uploadAvatar(file), status: "ready" });
    } catch {
      setNote({ text: "Couldn't save the photo. Try again.", tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  const bars = step ? <StepBars done={BARS[step]} total={3} /> : null;
  const noteEl = (
    <FormNote tone={note?.tone} srOnly={note?.srOnly}>
      {note?.text}
      {note?.login ? (
        <>
          {" "}
          <Link href={loginHref(next)} className="font-semibold text-white underline underline-offset-2">
            Log in instead
          </Link>
        </>
      ) : null}
    </FormNote>
  );

  if (step === null) return <AuthHero heroUrl={heroUrl} />;

  if (step === "account") {
    return (
      <AuthHero heroUrl={heroUrl} top={bars}>
        <form onSubmit={submitAccount} noValidate className="flex flex-col gap-3.5" aria-busy={busy === "form"}>
          <h1 className="sr-only">Sign up</h1>
          <TextField
            label="NAME"
            inputRef={nameRef}
            value={name}
            onValue={setName}
            error={errors.name}
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="next"
            maxLength={DISPLAY_NAME_MAX}
            placeholder="Your name"
            onNext={() => emailRef.current?.focus()}
          />
          <TextField
            label="EMAIL"
            inputRef={emailRef}
            value={email}
            onValue={setEmail}
            error={errors.email}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            placeholder="you@email.com"
            onNext={() => passwordRef.current?.focus()}
          />
          <PasswordField
            inputRef={passwordRef}
            value={password}
            onValue={setPassword}
            error={errors.password}
            autoComplete="new-password"
            placeholder="At least 8 characters"
          />
          {noteEl}
          <button type="submit" className={`${PRIMARY} mt-2`} disabled={busy === "form"}>
            {busy === "form" ? "Creating your account…" : "Continue"}
            {busy === "form" ? null : <Arrow />}
          </button>
          <p className="m-0 text-center text-sm text-[#8A8A8A]">
            Have an account?{" "}
            <Link href={loginHref(next)} className="font-semibold text-white">
              Log in
            </Link>
          </p>
        </form>
      </AuthHero>
    );
  }

  if (step === "confirm") {
    return (
      <AuthHero heroUrl={heroUrl} top={bars}>
        <div className="flex flex-col gap-3.5">
          <svg aria-hidden="true" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="M3 7l9 6 9-6" />
          </svg>
          <h1 className="m-0 text-[34px] font-bold leading-[1.05]">Check your email</h1>
          <p className="m-0 text-[15px] leading-[1.45] text-[#B0B0B0]">
            We sent a link to <span className="text-white">{email.trim().toLowerCase()}</span>. Open it to confirm your
            account, then come back here and tap Continue.
          </p>
          {noteEl}
          <button type="button" className={`${PRIMARY} mt-2`} disabled={!!busy} onClick={confirmed}>
            {busy === "form" ? "Checking…" : "I've confirmed, continue"}
          </button>
          <button type="button" className={SECONDARY} disabled={!!busy} onClick={resend}>
            {busy === "resend" ? "Sending…" : "Send it again"}
          </button>
          <button
            type="button"
            className={QUIET}
            disabled={!!busy}
            onClick={() => {
              setPassword("");
              go("account");
            }}
          >
            Use a different email
          </button>
        </div>
      </AuthHero>
    );
  }

  if (step === "password") {
    return (
      <AuthHero heroUrl={heroUrl} top={bars}>
        <form onSubmit={submitPassword} noValidate className="flex flex-col gap-3.5">
          <h1 className="m-0 text-[34px] font-bold leading-[1.05]">Choose a password</h1>
          <p className="m-0 text-[15px] leading-[1.45] text-[#B0B0B0]">Your email is confirmed. Pick a password to log in with next time.</p>
          <PasswordField
            inputRef={passwordRef}
            value={password}
            onValue={setPassword}
            error={errors.password}
            autoComplete="new-password"
            placeholder="At least 8 characters"
          />
          {noteEl}
          <button type="submit" className={`${PRIMARY} mt-2`} disabled={busy === "form"}>
            {busy === "form" ? "Saving…" : "Continue"}
            {busy === "form" ? null : <Arrow />}
          </button>
        </form>
      </AuthHero>
    );
  }

  if (step === "who") {
    return (
      <StepScreen top={bars}>
        <h1 className="m-0 text-[34px] font-bold leading-[1.05]">Who are you?</h1>
        <p className="m-0 mt-2.5 text-[15px] text-[#8A8A8A]">So we show you the right app.</p>
        <div className="mt-8 flex flex-col gap-3">
          <button type="button" className={CHOICE} disabled={!!busy} onClick={() => go("photo")}>
            <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="6" width="13" height="12" rx="2" />
                <path d="M16 10l5-3v10l-5-3" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold text-white">I&apos;m here to film</span>
              <span className="mt-0.5 block text-sm leading-snug text-[#8A8A8A]">
                Send clips from festivals and end up in the aftermovie.
              </span>
            </span>
          </button>
          <button type="button" className={CHOICE} disabled={!!busy} onClick={pickFestival}>
            <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#2A2A2A] bg-black">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 21V4M4 4h13l-2 4 2 4H4" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold text-white">{busy === "festival" ? "Setting up…" : "I run a festival"}</span>
              <span className="mt-0.5 block text-sm leading-snug text-[#8A8A8A]">
                List your festival and get videos made from your crowd&apos;s clips.
              </span>
            </span>
          </button>
        </div>
        <div className="mt-auto pt-8">{noteEl}</div>
      </StepScreen>
    );
  }

  if (step === "festival-demo") {
    return (
      <StepScreen top={bars}>
        <h1 className="m-0 text-[34px] font-bold leading-[1.05]">The festival side needs the live app</h1>
        <p className="m-0 mt-2.5 text-[15px] leading-[1.45] text-[#8A8A8A]">
          This demo runs without a database, so it can&apos;t make festival accounts. In the live app you&apos;d go
          straight to your festival dashboard from here.
        </p>
        <div className="mt-auto flex flex-col gap-3 pt-8">
          <button type="button" className={PRIMARY} onClick={() => go("photo")}>
            Continue as a fan
            <Arrow />
          </button>
          <button type="button" className={QUIET} onClick={() => go("who")}>
            Back
          </button>
        </div>
      </StepScreen>
    );
  }

  // step === "photo"
  const creditValue = creditName ?? me?.display_name ?? "";
  return (
    <StepScreen top={bars}>
      <h1 className="m-0 text-[34px] font-bold leading-[1.05]">How should the credits say it?</h1>
      <p className="m-0 mt-2.5 text-[15px] text-[#8A8A8A]">This is what shows at the end of every video you&apos;re in.</p>
      <div className="mt-8 flex flex-col items-center gap-4">
        <AvatarButton
          url={me?.avatar_url}
          name={creditValue}
          size={120}
          badge={36}
          busy={busy === "photo"}
          onPick={() => libraryRef.current?.click()}
          avatarClassName="border border-[#2A2A2A]"
        />
        <button type="button" className={CHIP} disabled={!!busy} onClick={() => libraryRef.current?.click()}>
          Choose a photo
        </button>
        {busy === "photo" ? <div className="text-[13px] text-[#8A8A8A]">Saving photo…</div> : null}
      </div>
      <div className="mt-8">
        <TextField
          label="NAME IN THE CREDITS"
          value={creditValue}
          onValue={setCreditName}
          type="text"
          autoComplete="name"
          autoCapitalize="words"
          enterKeyHint="done"
          maxLength={DISPLAY_NAME_MAX}
          placeholder="Your name"
        />
      </div>
      <div className="mt-auto flex flex-col gap-3 pt-8">
        {noteEl}
        <button type="button" className={PRIMARY} disabled={!creditValue.trim() || !!busy} onClick={() => finish(true)}>
          {busy === "save" ? "Saving…" : "Continue"}
          {busy === "save" ? null : <Arrow />}
        </button>
        <button type="button" className={QUIET} disabled={!!busy} onClick={() => finish(false)}>
          Skip for now
        </button>
      </div>
      <AvatarInputs libraryRef={libraryRef} onFile={onPhoto} />
    </StepScreen>
  );
}
