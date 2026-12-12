"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DISPLAY_NAME_MAX } from "@/lib/limits";
import { DEMO_NOTE, PASSWORD_MIN } from "@/lib/client/auth";
import { useMe } from "@/lib/client/me";
import { routeAfterSignIn } from "@/lib/client/role";
import { isDemoMode } from "@/lib/demo/festivals";
import { Spinner } from "../Spinner";
import { AuthHero } from "./AuthHero";
import { RoleChooser } from "./RoleChooser";
import { useAuthForm } from "./useAuthForm";

const LABEL = "flex flex-col gap-2 text-xs font-semibold tracking-[0.12em] text-[#8A8A8A]";
const FIELD =
  "h-[54px] rounded-2xl border border-[#2A2A2A] bg-[#141414] px-[18px] text-base font-normal tracking-normal text-white outline-none placeholder:text-[#8A8A8A] focus:border-[#5A5A5A] aria-invalid:border-[#FF6F66]";
const PRIMARY =
  "mt-2 flex h-[54px] items-center justify-center gap-2.5 rounded-2xl bg-white text-base font-bold text-black disabled:opacity-40";
const LINK = "font-semibold text-white";

function Arrow() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/**
 * `/` signed out (V2SignUp look): festival crowd photo fading to black, CROWDCUT wordmark and motto,
 * the form at the bottom on its own black fade (readable wherever the photo ends). Create account
 * (name, email, password) or Sign in (email, password), switched by a text link. Signed in -> the
 * role step if the account never chose, else `next` (a festival from a QR link) or home / the
 * dashboard by kind. Phone: full screen; desktop: a centred column.
 */
export function SignInScreen({ next }: { next: string | null }) {
  const router = useRouter();
  const [choosing, setChoosing] = useState(false);
  const { mode, error, busy, field, switchMode, submit } = useAuthForm("fan", async () => {
    useMe.getState().reset();
    const route = await routeAfterSignIn(next, "attendee");
    if (route.choose) return setChoosing(true);
    router.replace(route.to);
    router.refresh();
  });
  const signUp = mode === "sign_up";

  // New account, or one that never answered: "How are you using CrowdCut?" before any redirect.
  if (choosing) return <RoleChooser heroUrl={null} next={next} />;

  return (
    <div className="relative mx-auto min-h-dvh w-full max-w-[480px] overflow-hidden bg-black text-white">
      <AuthHero />
      <div className="absolute left-6 right-6 top-[calc(var(--top)+16px)] z-10">
        <div className="text-xl font-bold uppercase tracking-[0.04em]">CROWDCUT</div>
        <p className="m-0 mt-1.5 text-[15px] font-normal text-[#8A8A8A]">The crowd is the camera.</p>
      </div>

      <form
        onSubmit={submit}
        noValidate
        className="relative flex min-h-dvh flex-col justify-end gap-3.5 px-5 pb-[max(34px,calc(var(--safe-bottom)+16px))] pt-[300px]"
      >
        <h1 className="sr-only">{signUp ? "Create your CROWDCUT account" : "Sign in to CROWDCUT"}</h1>
        <div className="-mx-5 flex flex-col gap-3.5 bg-[linear-gradient(180deg,rgba(0,0,0,0)_0,#000_64px)] px-5 pt-16">
          {signUp ? (
            <label className={LABEL}>
              NAME
              <input type="text" autoComplete="name" placeholder="Your name" maxLength={DISPLAY_NAME_MAX} className={FIELD} {...field("name")} />
            </label>
          ) : null}
          <label className={LABEL}>
            EMAIL
            <input type="email" inputMode="email" autoComplete="email" placeholder="you@email.com" className={FIELD} {...field("email")} />
          </label>
          <label className={LABEL}>
            PASSWORD
            <input
              type="password"
              autoComplete={signUp ? "new-password" : "current-password"}
              placeholder={signUp ? `At least ${PASSWORD_MIN} characters` : "Your password"}
              className={FIELD}
              {...field("password")}
            />
          </label>
          {error ? (
            <p role="alert" className="m-0 text-center text-sm text-[#FF6F66]">
              {error.message}
              {error.offerSignIn ? (
                <>
                  {" "}
                  <button type="button" className={LINK} onClick={() => switchMode("sign_in")}>
                    Sign in
                  </button>
                </>
              ) : null}
            </p>
          ) : null}
          <button type="submit" disabled={busy} aria-busy={busy} className={PRIMARY}>
            {busy ? (signUp ? "Creating account…" : "Signing in…") : "Continue"}
            {busy ? <Spinner tone="dark" size={18} /> : <Arrow />}
          </button>
          <p className="m-0 text-center text-sm text-[#8A8A8A]">
            {signUp ? "Have an account? " : "New here? "}
            <button type="button" className={LINK} onClick={() => switchMode(signUp ? "sign_in" : "sign_up")}>
              {signUp ? "Sign in" : "Create account"}
            </button>
          </p>
          {isDemoMode() ? <p className="m-0 text-center text-[13px] text-[#6A6A6A]">{DEMO_NOTE}</p> : null}
        </div>
      </form>
    </div>
  );
}
