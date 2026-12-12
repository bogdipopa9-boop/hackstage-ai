// Where people go around sign up / log in (added on 12 Dec 2026 at Razvan's request: one way in for
// fans and festivals). Pure functions so they can be tested; every `next` goes through safeNext()
// (same-origin paths only, no open redirect).

import { safeNext } from "@/lib/client/safe-next";

export type AccountKind = "attendee" | "festival";
export type AccountSummary = { kind: AccountKind; onboarded: boolean };

const AUTH_SCREENS = ["/welcome", "/login", "/auth/", "/org/login"];

function isAuthScreen(path: string): boolean {
  const p = path.split(/[?#]/)[0];
  return AUTH_SCREENS.some((s) => (s.endsWith("/") ? p.startsWith(s) : p === s || p.startsWith(`${s}/`)));
}

/** `next` from a URL -> a same-site path, never an auth screen again (that would loop). Default: landing. */
export function cleanNext(raw: string | null | undefined, fallback = "/"): string {
  const n = safeNext(raw, fallback);
  return isAuthScreen(n) ? fallback : n;
}

const isOrgPath = (p: string) => p === "/org" || p.startsWith("/org/") || p.startsWith("/org?");

/** Fans go back where they were (default landing); the festival side is not theirs. */
export function fanDestination(next: string | null | undefined): string {
  const n = cleanNext(next);
  return isOrgPath(n) ? "/" : n;
}

/** Organizers go to their dashboard (or the /org page they were opening). */
export function festivalDestination(next: string | null | undefined): string {
  const n = cleanNext(next, "/org");
  return isOrgPath(n) ? n : "/org";
}

/** After log in, or when a signed-in person opens /welcome or /login. */
export function destinationFor(account: AccountSummary, next: string | null | undefined): string {
  if (account.kind === "festival") return account.onboarded ? festivalDestination(next) : "/org/welcome";
  return account.onboarded ? fanDestination(next) : welcomeHref(next);
}

function withNext(path: string, next: string | null | undefined, extra?: Record<string, string>): string {
  const params = new URLSearchParams(extra);
  const n = cleanNext(next, "");
  if (n && n !== "/") params.set("next", n);
  const q = params.toString();
  return q ? `${path}?${q}` : path;
}

/** Sign up (and the steps after it). `step=password` is the landing of the anonymous-upgrade email. */
export function welcomeHref(next?: string | null, step?: "password"): string {
  return withNext("/welcome", next, step ? { step } : undefined);
}

/** Log in. `step=new-password` is the landing of the "Email me a link" email. */
export function loginHref(next?: string | null, extra?: { step?: "new-password"; error?: string }): string {
  const e: Record<string, string> = {};
  if (extra?.step) e.step = extra.step;
  if (extra?.error) e.error = extra.error;
  return withNext("/login", next, e);
}

/** Email links land on /auth/callback, which exchanges the code and then opens `then` (a same-site path). */
export function callbackUrl(origin: string, then: string): string {
  return `${origin}/auth/callback?next=${encodeURIComponent(safeNext(then, "/"))}`;
}

export type GateState = { status: string; me: AccountSummary | null };

/**
 * Client gate on fan pages: signed out -> sign up (or log in on pages only an account has, like /me);
 * signed in but not through the welcome steps -> /welcome. null = stay. Network errors never redirect.
 */
export function gateTarget(state: GateState, here: string, signedOut: "signup" | "login" = "signup"): string | null {
  if (state.status === "signed_out") return signedOut === "login" ? loginHref(here) : welcomeHref(here);
  if (state.status === "ready" && state.me && !state.me.onboarded) return welcomeHref(here);
  return null;
}
