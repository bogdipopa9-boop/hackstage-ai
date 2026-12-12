// Fan and festival accounts in the browser (added on 12 Dec 2026 at Razvan's request: one way in,
// name + email + password, then "Who are you?"). Supabase Auth when configured, otherwise the demo profile.
//
// Passwords: only ever passed straight into a supabase-js call. Never stored (no localStorage, no
// persisted state, no URL), never logged, never put in an error. Callers clear their own field after use.

import type { Me } from "@/lib/data/me";
import { isDemoMode } from "@/lib/demo/festivals";
import { isAccount, signUpOutcome, upgradeOutcome } from "@/lib/auth/account";
import { authProblem, type AuthErrorLike, type AuthProblem } from "@/lib/auth/errors";
import { callbackUrl, loginHref, welcomeHref } from "@/lib/auth/routing";
import { clearDemoAccount, demoLogIn, demoSignUp, readDemoAccount, writeDemoAccount } from "@/lib/auth/demo-account";
import type { SignUpInput } from "@/lib/validation/auth";
import { api } from "./api";
import { browserStorage, useMe } from "./me";
import { useMediaStore } from "./media-store";
import { browserClient, signOut } from "./session";
import { useUploads } from "./upload";

export type Failure = { ok: false; problem: AuthProblem };
export type Done<T = unknown> = ({ ok: true } & T) | Failure;

const online = () => typeof navigator === "undefined" || navigator.onLine !== false;
const fail = (err: unknown): Failure => ({ ok: false, problem: authProblem(err as AuthErrorLike, online()) });
const origin = () => window.location.origin;

function client() {
  const sb = browserClient();
  if (!sb) throw Object.assign(new Error("Supabase is not configured"), { status: 500 });
  return sb;
}

/** Saves the sign-up name on the profile (the 0006 trigger already does it for brand-new users). */
async function saveName(name: string): Promise<void> {
  await api<Me>("/api/me", { method: "PUT", body: { display_name: name } }).catch(() => undefined);
}

/** Sets the signed-in user's password. "Same as before" counts as done (a second tab may have set it). */
export async function setPassword(password: string): Promise<Done> {
  if (isDemoMode()) return { ok: true };
  try {
    const { error } = await client().auth.updateUser({ password });
    if (error && authProblem(error) !== "same_password") return fail(error);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export type SignUpDone = Done<{ outcome: "signed_in" | "confirm_email"; upgrade: boolean }>;

/**
 * Sign up.
 * - Old anonymous session on this browser (from before accounts): link the email to that same user with
 *   updateUser, so the clips it sent stay its own. Supabase only lets an anonymous user set a password once
 *   the email is verified: with "Confirm email" off that is immediate; with it on, a confirmation email
 *   goes out and the password is set after the link (welcome step "password") or on "I've confirmed".
 * - Otherwise a plain signUp. With "Confirm email" on there is no session yet: "Check your email".
 */
export async function signUpAccount(input: SignUpInput, next: string | null): Promise<SignUpDone> {
  if (isDemoMode()) {
    writeDemoAccount(browserStorage(), demoSignUp(input));
    return { ok: true, outcome: "signed_in", upgrade: false };
  }
  if (!online()) return { ok: false, problem: "offline" };
  try {
    const sb = client();
    const { data: current } = await sb.auth.getSession();
    const user = current.session?.user;
    if (user && !isAccount(user)) {
      const { data, error } = await sb.auth.updateUser(
        { email: input.email, data: { display_name: input.name } },
        { emailRedirectTo: callbackUrl(origin(), welcomeHref(next, "password")) },
      );
      if (error) return fail(error);
      if (upgradeOutcome(data.user, input.email) === "confirm_email") return { ok: true, outcome: "confirm_email", upgrade: true };
      return finishUpgrade(input);
    }
    if (user && user.email?.toLowerCase() === input.email) {
      // A half-finished upgrade (email linked, password refused, e.g. too weak): just set the password.
      return finishUpgrade(input);
    }
    const { data, error } = await sb.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: { display_name: input.name },
        emailRedirectTo: callbackUrl(origin(), welcomeHref(next)),
      },
    });
    if (error) return fail(error);
    const outcome = signUpOutcome(data);
    if (outcome === "email_taken") return { ok: false, problem: "email_taken" };
    if (outcome === "signed_in") await saveName(input.name);
    return { ok: true, outcome, upgrade: false };
  } catch (err) {
    return fail(err);
  }
}

async function finishUpgrade(input: SignUpInput): Promise<SignUpDone> {
  const set = await setPassword(input.password);
  if (!set.ok) return set;
  // A fresh access token: the old one still says is_anonymous = true.
  await client().auth.refreshSession();
  await saveName(input.name);
  return { ok: true, outcome: "signed_in", upgrade: true };
}

/**
 * "I've confirmed" on the Check-your-email step (the tab kept the password in memory while waiting).
 * Plain sign up: log in with it (fails with email_not_confirmed until the link was opened).
 * Upgrade: refresh the session; once the user is no longer anonymous, set the password.
 */
export async function continueAfterConfirm(input: SignUpInput, upgrade: boolean): Promise<Done> {
  if (isDemoMode()) return { ok: true };
  if (!online()) return { ok: false, problem: "offline" };
  try {
    const sb = client();
    if (!upgrade) {
      const { error } = await sb.auth.signInWithPassword({ email: input.email, password: input.password });
      return error ? fail(error) : { ok: true };
    }
    const { data, error } = await sb.auth.refreshSession();
    if (error) return fail(error);
    if (!isAccount(data.user)) return { ok: false, problem: "email_not_confirmed" };
    return finishUpgrade(input);
  } catch (err) {
    return fail(err);
  }
}

/** "Send it again" on the Check-your-email step. */
export async function resendConfirmation(email: string, upgrade: boolean, next: string | null): Promise<Done> {
  if (isDemoMode()) return { ok: true };
  try {
    const { error } = await client().auth.resend({
      type: upgrade ? "email_change" : "signup",
      email,
      options: { emailRedirectTo: callbackUrl(origin(), upgrade ? welcomeHref(next, "password") : welcomeHref(next)) },
    });
    return error ? fail(error) : { ok: true };
  } catch (err) {
    return fail(err);
  }
}

/** Log in with email + password. Demo mode: restores (or starts) the local profile; the password is dropped. */
export async function logInWithPassword(email: string, password: string): Promise<Done> {
  if (isDemoMode()) {
    const store = browserStorage();
    writeDemoAccount(store, demoLogIn(readDemoAccount(store), email));
    return { ok: true };
  }
  if (!online()) return { ok: false, problem: "offline" };
  try {
    const { error } = await client().auth.signInWithPassword({ email, password });
    return error ? fail(error) : { ok: true };
  } catch (err) {
    return fail(err);
  }
}

/**
 * "Forgot your password? Email me a link": a one-time sign-in link for an existing account only
 * (shouldCreateUser: false). It lands on /login?step=new-password to pick a new password. An unknown
 * email gets the same "sent" answer, so this can't be used to find out who has an account.
 */
export async function sendSignInLink(email: string, next: string | null): Promise<Done> {
  if (isDemoMode()) return { ok: false, problem: "server" };
  if (!online()) return { ok: false, problem: "offline" };
  try {
    const { error } = await client().auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: callbackUrl(origin(), loginHref(next, { step: "new-password" })),
      },
    });
    if (error) {
      const problem = authProblem(error);
      return problem === "invalid_credentials" ? { ok: true } : { ok: false, problem };
    }
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

/** "I run a festival": the server turns the signed-in account into a festival account (0004 rule). */
export async function becomeFestival(): Promise<Me> {
  const me = await api<Me>("/api/me/festival-account", { method: "POST" });
  useMe.setState({ me, status: "ready" });
  return me;
}

/** Drops everything this browser keeps for the signed-in account (not other people's keys, not settings). */
export function clearLocalAccountState(): void {
  clearDemoAccount(browserStorage());
  useMe.getState().reset();
  // Clips picked or sending belong to the account that picked them.
  useUploads.getState().reset();
  useMediaStore.getState().clear();
  useMediaStore.setState({ slug: null, artistId: null });
}

/**
 * Log out (fans and festivals): Supabase session of this browser, then all local account state, then a
 * full page load of `dest` so no screen keeps the previous account's data in memory. If the browser
 * later restores this page from its back/forward cache, it reloads instead of showing it.
 */
export async function logOut(dest: string = loginHref()): Promise<void> {
  try {
    await signOut();
  } catch {
    // supabase-js removes the local session before it calls the server, so this device is signed out anyway
  }
  clearLocalAccountState();
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) window.location.reload();
  });
  window.location.replace(dest);
}
