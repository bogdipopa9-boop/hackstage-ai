// Email + password sign-in for fans (`/`) and organizers (`/org/login`), since 12 Dec. No email
// confirmation: sign-up returns a session straight away (project setting in supabase/config.toml).
// Demo mode (no Supabase): fans get a local profile + flag cookie, organizers the Task 8 demo cookie.

import { z } from "zod";
import { DISPLAY_NAME_MAX } from "@/lib/limits";
import { api, ApiClientError } from "./api";
import { demoFanSignIn } from "./demo-fan";
import { safeNext } from "./safe-next";
import { browserClient } from "./session";

export type AuthMode = "sign_in" | "sign_up";
export type AuthSide = "fan" | "festival";
export type AuthField = "name" | "email" | "password";
export type AuthValues = { name: string; email: string; password: string };

export const PASSWORD_MIN = 8;

export const DEMO_NOTE = "Demo mode: nothing leaves this device.";

export const AUTH_MESSAGES = {
  name: "Enter your name.",
  email: "Enter a valid email.",
  password: `Use at least ${PASSWORD_MIN} characters for your password.`,
  wrong: "Wrong email or password.",
  exists: "This email already has an account.",
  weak: "That password is too easy to guess. Try a longer one.",
  network: "Can't reach the server. Check your connection and try again.",
  rate: "Too many tries. Wait a minute and try again.",
  confirm: "This account still needs email confirmation, so it can't sign in yet.",
  closed: "New accounts are turned off right now.",
  failedIn: "Couldn't sign you in. Try again.",
  failedUp: "Couldn't create your account. Try again.",
} as const;

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

/**
 * The first problem with the form, or null when it can be sent. Sign-in: email + password.
 * Create account: also a name on the fan side (organizers give theirs on /org/welcome).
 */
export function validateAuthForm(
  mode: AuthMode,
  side: AuthSide,
  values: AuthValues,
): { field: AuthField; message: string } | null {
  if (mode === "sign_up" && side === "fan") {
    const name = values.name.trim();
    if (!name || name.length > DISPLAY_NAME_MAX) return { field: "name", message: AUTH_MESSAGES.name };
  }
  if (!emailSchema.safeParse(values.email).success) return { field: "email", message: AUTH_MESSAGES.email };
  if (values.password.length < PASSWORD_MIN) return { field: "password", message: AUTH_MESSAGES.password };
  return null;
}

export class AuthFailure extends Error {
  constructor(
    message: string,
    /** "This email already has an account": the form offers Sign in. */
    public readonly offerSignIn = false,
  ) {
    super(message);
    this.name = "AuthFailure";
  }
}

type AuthErrorLike = { code?: string; status?: number; name?: string; message?: string };

/** Supabase (or fetch) error -> the copy the form shows. Wrong email and wrong password read the same. */
export function authErrorMessage(err: unknown, mode: AuthMode): { message: string; offerSignIn: boolean } {
  if (err instanceof AuthFailure) return { message: err.message, offerSignIn: err.offerSignIn };
  const e = (err ?? {}) as AuthErrorLike;
  const code = e.code ?? "";
  const text = (e.message ?? "").toLowerCase();
  const say = (message: string, offerSignIn = false) => ({ message, offerSignIn });
  if (code === "invalid_credentials" || code === "user_not_found" || text.includes("invalid login credentials")) {
    return say(AUTH_MESSAGES.wrong);
  }
  if (code === "user_already_exists" || code === "email_exists" || text.includes("already registered")) {
    return say(AUTH_MESSAGES.exists, true);
  }
  if (code === "weak_password") return say(AUTH_MESSAGES.weak);
  if (code === "email_address_invalid") return say(AUTH_MESSAGES.email);
  if (code === "email_not_confirmed") return say(AUTH_MESSAGES.confirm);
  if (code === "signup_disabled" || code === "email_provider_disabled") return say(AUTH_MESSAGES.closed);
  if (code.startsWith("over_") || e.status === 429) return say(AUTH_MESSAGES.rate);
  if (e.name === "AuthRetryableFetchError" || e.name === "TypeError" || e.status === 0) return say(AUTH_MESSAGES.network);
  return say(mode === "sign_in" ? AUTH_MESSAGES.failedIn : AUTH_MESSAGES.failedUp);
}

/**
 * Signs in or creates the account. Throws (an AuthFailure or a Supabase/fetch error) on failure;
 * `authErrorMessage` turns it into copy. Values are validated by the caller (validateAuthForm).
 */
export async function submitAuth(mode: AuthMode, side: AuthSide, values: AuthValues): Promise<void> {
  const email = values.email.trim().toLowerCase();
  const name = values.name.trim();
  const sb = browserClient();

  if (!sb) {
    // Demo mode: nothing leaves this device (any email + password of 8+ characters works).
    if (side === "fan") {
      demoFanSignIn({ email, ...(mode === "sign_up" ? { name } : {}) });
      return;
    }
    try {
      await api("/api/demo/login", { method: "POST", body: { email } });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 400) throw new AuthFailure(AUTH_MESSAGES.email);
      throw err;
    }
    return;
  }

  if (mode === "sign_in") {
    const { error } = await sb.auth.signInWithPassword({ email, password: values.password });
    if (error) throw error;
    return;
  }

  const data: Record<string, string> = side === "festival" ? { kind: "festival" } : { display_name: name };
  const { data: res, error } = await sb.auth.signUp({ email, password: values.password, options: { data } });
  if (error) throw error;
  // With email confirmation off, sign-up signs in. If the project still asks for confirmation there is
  // no session (and an existing email comes back as a user with no identities).
  if (!res.session) {
    if (res.user && res.user.identities?.length === 0) throw new AuthFailure(AUTH_MESSAGES.exists, true);
    throw new AuthFailure(AUTH_MESSAGES.confirm);
  }
}

/** Where a signed-out visitor goes: the sign-in screen at `/`, remembering the page (`/?next=…`). */
export function signInPath(here: string): string {
  const next = safeNext(here, "/");
  return next === "/" ? "/" : `/?next=${encodeURIComponent(next)}`;
}

/** Where to go after signing in at `/`: `next` if it is a page on this site, otherwise home. */
export function afterSignIn(next: string | null | undefined): string {
  return safeNext(next, "/");
}
