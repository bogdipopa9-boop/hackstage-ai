"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DEMO_NOTE, PASSWORD_MIN } from "@/lib/client/auth";
import { DISPLAY_NAME_MAX } from "@/lib/limits";
import { useMe } from "@/lib/client/me";
import { routeAfterSignIn } from "@/lib/client/role";
import { isDemoMode } from "@/lib/demo/festivals";
import { RoleChooser } from "@/components/auth/RoleChooser";
import { useAuthForm } from "@/components/auth/useAuthForm";
import { BTN_PRIMARY, ERROR_TEXT, FIELD, INPUT } from "./styles";

/** `?error=` from /auth/callback (parked magic links; nothing links there since 12 Dec). */
const LINK_ERRORS: Record<string, string> = {
  link: "That sign-in link expired or was already used. Sign in with your email and password.",
  unconfigured: "Sign-in needs the database, and Supabase is not configured yet.",
};

const INPUT_CLASS = `${INPUT} h-[52px] rounded-[14px] px-4 text-base aria-invalid:border-[#FF6F66]`;
const LINK = "font-semibold text-white";

/**
 * /org/login (OrgLogin): email + password, Sign in or Create festival account. Then the same role
 * step as the fan side: an account that never chose sees "How are you using CrowdCut?" with "I run a
 * festival" stressed; one that chose goes by kind (festival -> /org; attendee -> /). Create account also
 * asks for the name (saved as display_name, as on the fan side). Demo mode: any email + password of 8+ characters; choosing festival
 * signs in to the demo dashboard via POST /api/demo/login.
 */
export function LoginForm({ error: linkError }: { error: string | null }) {
  const router = useRouter();
  const [choosing, setChoosing] = useState(false);
  const { mode, error, busy, field, switchMode, submit } = useAuthForm(
    "festival",
    async () => {
      useMe.getState().reset();
      const route = await routeAfterSignIn(null, "festival");
      if (route.choose) return setChoosing(true);
      router.replace(route.to);
      router.refresh();
    },
    "sign_in",
  );
  const signUp = mode === "sign_up";
  // Never answered "How are you using CrowdCut?": ask now, with "I run a festival" stressed.
  if (choosing) return <RoleChooser heroUrl={null} next={null} highlight="festival" overlay />;

  const message = error?.message ?? (linkError ? (LINK_ERRORS[linkError] ?? LINK_ERRORS.link) : null);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-[22px]">
      <div>
        <h1 className="m-0 text-[34px] font-bold leading-[1.05] sm:text-[40px]">Let your crowd make your content.</h1>
        <p className="mb-0 mt-3 text-base leading-[1.45] text-[#9A9A9A]">
          {signUp ? "Create your festival account with your work email." : "Sign in with your festival email and password."}
        </p>
      </div>
      {signUp ? (
        <label className={FIELD}>
          Your name
          <input
            type="text"
            autoComplete="name"
            placeholder="Your name"
            maxLength={DISPLAY_NAME_MAX}
            className={INPUT_CLASS}
            {...field("name")}
          />
        </label>
      ) : null}
      <label className={FIELD}>
        Work email
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@yourfestival.ro"
          className={INPUT_CLASS}
          {...field("email")}
        />
      </label>
      <label className={FIELD}>
        Password
        <input
          type="password"
          autoComplete={signUp ? "new-password" : "current-password"}
          placeholder={signUp ? `At least ${PASSWORD_MIN} characters` : "Your password"}
          className={INPUT_CLASS}
          {...field("password")}
        />
      </label>
      {message ? (
        <p role="alert" className={`m-0 ${ERROR_TEXT}`}>
          {message}
          {error?.offerSignIn ? (
            <>
              {" "}
              <button type="button" className={LINK} onClick={() => switchMode("sign_in")}>
                Sign in
              </button>
            </>
          ) : null}
        </p>
      ) : null}
      <button type="submit" disabled={busy} className={BTN_PRIMARY}>
        {busy ? (signUp ? "Creating account…" : "Signing in…") : signUp ? "Create festival account" : "Sign in"}
      </button>
      <div className="text-center text-[13px] text-[#6A6A6A]">
        {signUp ? "Already have an account? " : "New here? "}
        <button type="button" className={LINK} onClick={() => switchMode(signUp ? "sign_in" : "sign_up")}>
          {signUp ? "Sign in" : "Create festival account"}
        </button>
      </div>
      {isDemoMode() ? <div className="text-center text-[13px] text-[#6A6A6A]">{DEMO_NOTE}</div> : null}
    </form>
  );
}
