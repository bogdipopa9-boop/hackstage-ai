"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { isDemoMode } from "@/lib/demo/festivals";
import { api, ApiClientError } from "@/lib/client/api";
import { browserClient } from "@/lib/client/session";
import { BTN_PRIMARY, ERROR_TEXT, FIELD, INPUT } from "./styles";

const LINK_ERRORS: Record<string, string> = {
  link: "That sign-in link expired or was already used. Send a new one.",
  unconfigured: "Sign-in needs the database, and Supabase is not configured yet.",
};

/**
 * /org/login (OrgLogin): email form -> "Check your email". The same link creates the account.
 * Demo mode (no Supabase): any email signs in on this device via POST /api/demo/login.
 */
export function LoginForm({ error: linkError }: { error: string | null }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(linkError ? (LINK_ERRORS[linkError] ?? LINK_ERRORS.link) : null);
  const demo = isDemoMode();

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const sb = browserClient();
    const value = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(value)) {
      setError("Enter your work email.");
      return;
    }
    setBusy(true);
    setError(null);
    if (!sb) {
      // Demo mode (no Supabase client): the demo cookie is the session.
      try {
        await api("/api/demo/login", { method: "POST", body: { email: value } });
        router.replace("/org");
        router.refresh();
      } catch (err) {
        setBusy(false);
        setError(err instanceof ApiClientError && err.status === 400 ? "Enter your work email." : "Couldn't sign you in. Try again.");
      }
      return;
    }
    const { error: err } = await sb.auth.signInWithOtp({
      email: value,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/org`,
        data: { kind: "festival" },
      },
    });
    setBusy(false);
    if (err) {
      setError(err.status === 429 ? "Too many links in a row. Wait a minute and try again." : "Couldn't send the link. Try again.");
      return;
    }
    setSentTo(value);
  };

  if (sentTo) {
    return (
      <div className="flex flex-col gap-[18px]">
        <svg aria-hidden="true" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 7l9 6 9-6" />
        </svg>
        <h1 className="m-0 text-[36px] font-bold leading-[1.05]">Check your email</h1>
        <p className="m-0 text-base leading-[1.45] text-[#9A9A9A]">
          We sent a sign-in link to <span className="text-white">{sentTo}</span>. Open it in this browser on this device.
        </p>
        <button
          type="button"
          onClick={() => {
            setSentTo(null);
            setError(null);
          }}
          className="p-2 text-sm text-[#9A9A9A]"
        >
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={send} noValidate className="flex flex-col gap-[22px]">
      <div>
        <h1 className="m-0 text-[34px] font-bold leading-[1.05] sm:text-[40px]">Let your crowd make your content.</h1>
        <p className="mb-0 mt-3 text-base leading-[1.45] text-[#9A9A9A]">
          {demo ? "Sign in with your festival email." : "Sign in with your festival email. No password, we send you a link."}
        </p>
      </div>
      <label className={FIELD}>
        Work email
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@yourfestival.ro"
          className={`${INPUT} h-[52px] rounded-[14px] px-4 text-base`}
        />
      </label>
      {error ? (
        <p role="alert" className={`m-0 ${ERROR_TEXT}`}>
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={busy} className={BTN_PRIMARY}>
        {demo ? (busy ? "Signing in…" : "Sign in") : busy ? "Sending…" : "Send me a sign-in link"}
      </button>
      <div className="text-center text-[13px] text-[#6A6A6A]">
        {demo ? "Demo mode: any email signs you in on this device." : "New here? The same link creates your account."}
      </div>
    </form>
  );
}
