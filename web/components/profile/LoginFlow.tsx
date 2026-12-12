"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { NAV_FORWARD, NAV_NONE } from "@/components/app/PageTransition";
import { logInWithPassword, resendConfirmation, sendSignInLink, setPassword as savePassword } from "@/lib/client/auth";
import { useMe } from "@/lib/client/me";
import { isDemoMode } from "@/lib/demo/festivals";
import { authMessage, isPasswordProblem, type AuthProblem } from "@/lib/auth/errors";
import { destinationFor, welcomeHref } from "@/lib/auth/routing";
import { emailLinkSchema, fieldErrors, logInSchema, newPasswordSchema, passwordSchema, type FieldErrors } from "@/lib/validation/auth";
import { AuthHero, Arrow, FormNote, PasswordField, PRIMARY, QUIET, TextField } from "./AuthKit";

type Mode = "password" | "link" | "sent" | "new-password";

const LINK_ERRORS: Record<string, string> = {
  link: "That link didn't work here. It may have expired, been used already, or been opened in another browser. If you were confirming your email, try logging in.",
  unconfigured: "Logging in needs the database, and Supabase is not configured yet.",
};

const QUIET_LINK = "text-[13px] font-semibold normal-case tracking-normal text-[#BDBDBD] focus-visible:outline-2 focus-visible:outline-white";

/**
 * /login (added on 12 Dec 2026 at Razvan's request): one way in for fans and festivals, in the V2SignUp
 * look. Email + password -> organizers to /org, fans to `next` (default the landing page).
 * "Forgot your password?" sends a one-time sign-in link (existing accounts only) that comes back to
 * `step=new-password` to choose a new password.
 */
export function LoginFlow({
  heroUrl,
  next,
  step,
  linkError,
}: {
  heroUrl: string | null;
  next: string;
  step: "new-password" | null;
  linkError: string | null;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode | null>(null);
  const [email, setEmail] = useState("");
  // In memory only, cleared after every attempt (never stored, never in the URL).
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState<{ text: string; tone: "error" | "info"; srOnly?: boolean } | null>(
    linkError ? { text: LINK_ERRORS[linkError] ?? LINK_ERRORS.link, tone: "error" } : null,
  );
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const [busy, setBusy] = useState<"form" | "resend" | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  /** Signed in: organizers to the dashboard, fans back where they were (or through /welcome if unfinished). */
  const proceed = async (how: string[]) => {
    const m = await useMe.getState().load(true);
    if (!m) {
      setBusy(null);
      setNote({ text: "Couldn't open your account. Check your connection and try again.", tone: "error" });
      return;
    }
    router.replace(destinationFor(m, next), { transitionTypes: how });
  };

  // Already signed in? Go on. The "Email me a link" landing needs that session to set a new password.
  useEffect(() => {
    let alive = true;
    void useMe
      .getState()
      .load(true)
      .then((m) => {
        if (!alive) return;
        if (step === "new-password" && !isDemoMode()) {
          if (m) return setMode("new-password");
          setNote({ text: LINK_ERRORS.link, tone: "error" });
          return setMode("password");
        }
        if (m) {
          router.replace(destinationFor(m, next), { transitionTypes: [NAV_NONE] });
          return;
        }
        setMode("password");
      });
    return () => {
      alive = false;
    };
  }, [router, next, step]);

  const go = (to: Mode) => {
    setErrors({});
    setNote(null);
    setUnconfirmed(null);
    setMode(to);
  };

  const invalid = (errs: FieldErrors) => {
    setErrors(errs);
    (errs.email ? emailRef : passwordRef).current?.focus();
    setNote({ text: errs.email ?? errs.password ?? "", tone: "error", srOnly: true });
  };

  const problem = (p: AuthProblem, action: "login" | "link" | "password") => {
    const text = authMessage(p, action);
    if (isPasswordProblem(p)) {
      setErrors({ password: text });
      passwordRef.current?.focus();
      return setNote({ text, tone: "error", srOnly: true });
    }
    setNote({ text, tone: "error" });
  };

  const logIn = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    // Demo mode keeps no password, so it only checks the length like sign up did.
    const schema = isDemoMode() ? logInSchema.extend({ password: passwordSchema }) : logInSchema;
    const parsed = schema.safeParse({ email, password });
    if (!parsed.success) return invalid(fieldErrors(parsed.error));
    setErrors({});
    setNote(null);
    setUnconfirmed(null);
    setBusy("form");
    const res = await logInWithPassword(parsed.data.email, parsed.data.password);
    setPassword("");
    if (!res.ok) {
      setBusy(null);
      if (res.problem === "email_not_confirmed") setUnconfirmed(parsed.data.email);
      if (res.problem === "invalid_credentials") passwordRef.current?.focus();
      return problem(res.problem, "login");
    }
    await proceed([NAV_FORWARD]);
  };

  const resend = async () => {
    if (!unconfirmed) return;
    setBusy("resend");
    const res = await resendConfirmation(unconfirmed, false, next);
    setBusy(null);
    setNote(res.ok ? { text: "Sent again. Open the link, then log in.", tone: "info" } : { text: authMessage(res.problem, "link"), tone: "error" });
  };

  const sendLink = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const parsed = emailLinkSchema.safeParse({ email });
    if (!parsed.success) return invalid(fieldErrors(parsed.error));
    setErrors({});
    setNote(null);
    setBusy("form");
    const res = await sendSignInLink(parsed.data.email, next);
    setBusy(null);
    if (!res.ok) return problem(res.problem, "link");
    setEmail(parsed.data.email);
    go("sent");
  };

  const saveNew = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const parsed = newPasswordSchema.safeParse({ password });
    if (!parsed.success) return invalid(fieldErrors(parsed.error));
    setBusy("form");
    setNote(null);
    const res = await savePassword(parsed.data.password);
    if (!res.ok) {
      setBusy(null);
      return problem(res.problem, "password");
    }
    setPassword("");
    await proceed([NAV_FORWARD]);
  };

  const noteEl = (
    <FormNote tone={note?.tone} srOnly={note?.srOnly}>
      {note?.text}
    </FormNote>
  );

  const emailField = (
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
      enterKeyHint={mode === "link" ? "send" : "next"}
      placeholder="you@email.com"
      onNext={mode === "password" ? () => passwordRef.current?.focus() : undefined}
    />
  );

  if (mode === null) return <AuthHero heroUrl={heroUrl} />;

  if (mode === "link") {
    return (
      <AuthHero heroUrl={heroUrl}>
        <form onSubmit={sendLink} noValidate className="flex flex-col gap-3.5" aria-busy={busy === "form"}>
          <h1 className="m-0 text-[34px] font-bold leading-[1.05]">Forgot your password?</h1>
          <p className="m-0 text-[15px] leading-[1.45] text-[#B0B0B0]">
            {isDemoMode()
              ? "This demo can't send email, and it never keeps your password: log in with your email and any password of 8 or more characters."
              : "We'll email you a link that logs you in. Then you can choose a new password."}
          </p>
          {isDemoMode() ? null : emailField}
          {noteEl}
          {isDemoMode() ? null : (
            <button type="submit" className={`${PRIMARY} mt-2`} disabled={busy === "form"}>
              {busy === "form" ? "Sending…" : "Email me a link"}
            </button>
          )}
          <button type="button" className={QUIET} onClick={() => go("password")}>
            Back to log in
          </button>
        </form>
      </AuthHero>
    );
  }

  if (mode === "sent") {
    return (
      <AuthHero heroUrl={heroUrl}>
        <div className="flex flex-col gap-3.5">
          <svg aria-hidden="true" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="M3 7l9 6 9-6" />
          </svg>
          <h1 className="m-0 text-[34px] font-bold leading-[1.05]">Check your email</h1>
          <p className="m-0 text-[15px] leading-[1.45] text-[#B0B0B0]">
            If there&apos;s an account for <span className="text-white">{email}</span>, we sent it a link. Open it in
            this browser to log in and choose a new password.
          </p>
          {noteEl}
          <button type="button" className={`${QUIET} mt-2`} onClick={() => go("link")}>
            Use a different email
          </button>
          <button type="button" className={QUIET} onClick={() => go("password")}>
            Back to log in
          </button>
        </div>
      </AuthHero>
    );
  }

  if (mode === "new-password") {
    return (
      <AuthHero heroUrl={heroUrl}>
        <form onSubmit={saveNew} noValidate className="flex flex-col gap-3.5" aria-busy={busy === "form"}>
          <h1 className="m-0 text-[34px] font-bold leading-[1.05]">Choose a new password</h1>
          <p className="m-0 text-[15px] leading-[1.45] text-[#B0B0B0]">You&apos;re logged in. Pick a password for next time.</p>
          <PasswordField
            label="NEW PASSWORD"
            inputRef={passwordRef}
            value={password}
            onValue={setPassword}
            error={errors.password}
            autoComplete="new-password"
            placeholder="At least 8 characters"
          />
          {noteEl}
          <button type="submit" className={`${PRIMARY} mt-2`} disabled={!!busy}>
            {busy === "form" ? "Saving…" : "Save password"}
          </button>
          <button
            type="button"
            className={QUIET}
            disabled={!!busy}
            onClick={() => {
              setPassword("");
              setBusy("form");
              void proceed([NAV_FORWARD]);
            }}
          >
            Skip for now
          </button>
        </form>
      </AuthHero>
    );
  }

  return (
    <AuthHero heroUrl={heroUrl}>
      <form onSubmit={logIn} noValidate className="flex flex-col gap-3.5" aria-busy={busy === "form"}>
        <h1 className="sr-only">Log in</h1>
        {emailField}
        <PasswordField
          inputRef={passwordRef}
          value={password}
          onValue={setPassword}
          error={errors.password}
          autoComplete="current-password"
          placeholder="Your password"
          after={
            <button type="button" className={QUIET_LINK} onClick={() => go("link")}>
              Forgot your password?
            </button>
          }
        />
        {noteEl}
        {unconfirmed ? (
          <button type="button" className={QUIET} disabled={!!busy} onClick={resend}>
            {busy === "resend" ? "Sending…" : "Send the confirmation email again"}
          </button>
        ) : null}
        <button type="submit" className={`${PRIMARY} mt-2`} disabled={busy === "form"}>
          {busy === "form" ? "Logging in…" : "Log in"}
          {busy === "form" ? null : <Arrow />}
        </button>
        <p className="m-0 text-center text-sm text-[#8A8A8A]">
          New here?{" "}
          <Link href={welcomeHref(next)} className="font-semibold text-white">
            Sign up
          </Link>
        </p>
      </form>
    </AuthHero>
  );
}
