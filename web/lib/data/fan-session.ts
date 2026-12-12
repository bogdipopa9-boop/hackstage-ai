import { cookies } from "next/headers";
import { isDemoMode } from "@/lib/demo/festivals";
import { DEMO_FAN_COOKIE, DEMO_ROLE_COOKIE, isDemoFanFlag, parseDemoKind } from "@/lib/demo/fan-session";
import { createClient } from "@/lib/supabase/server";
import { getMe } from "./me";

/** The verified, non-anonymous user id of this request, or null (Supabase mode). */
async function signedInUserId(): Promise<string | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims || data.claims.is_anonymous) return null;
    return typeof data.claims.sub === "string" ? data.claims.sub : null;
  } catch {
    return null;
  }
}

/**
 * Is someone signed in on this request (fan pages)? Request-time: call inside a Suspense boundary.
 * Supabase: a verified, non-anonymous session (anonymous sign-in was removed on 12 Dec; a leftover
 * anonymous session counts as signed out). Demo mode: the cc_demo_fan flag cookie.
 * This only picks a screen; the API routes still check the session on every request.
 */
export async function isFanSignedIn(): Promise<boolean> {
  if (isDemoMode()) return isDemoFanFlag((await cookies()).get(DEMO_FAN_COOKIE)?.value);
  return (await signedInUserId()) !== null;
}

/** Supabase's session cookie (sb-<project>-auth-token, split into .0, .1, ... when large). */
const SUPABASE_SESSION_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;

/**
 * Does this request carry a session cookie at all? Cookie names only: no verification, no network.
 * It only picks a loading state (home skeleton vs plain black) so `/` can paint at once; the real
 * check (getFanState, isFanSignedIn) still decides what renders.
 */
export async function hasSessionCookie(): Promise<boolean> {
  const jar = await cookies();
  if (isDemoMode()) return isDemoFanFlag(jar.get(DEMO_FAN_COOKIE)?.value);
  return jar.getAll().some((c) => SUPABASE_SESSION_COOKIE.test(c.name));
}

export type FanState = { state: "signed_out" } | { state: "choose" } | { state: "ok"; kind: "attendee" | "festival" };

/**
 * For `/`: signed out (sign-in screen), signed in but never answered "How are you using CrowdCut?"
 * (the chooser), or signed in with a kind (home). If the profile can't be read, home: the page's own
 * loading handles a missing profile, and nobody is locked out by a database hiccup.
 */
export async function getFanState(): Promise<FanState> {
  if (isDemoMode()) {
    const jar = await cookies();
    if (!isDemoFanFlag(jar.get(DEMO_FAN_COOKIE)?.value)) return { state: "signed_out" };
    const kind = parseDemoKind(jar.get(DEMO_ROLE_COOKIE)?.value);
    return kind ? { state: "ok", kind } : { state: "choose" };
  }
  const userId = await signedInUserId();
  if (!userId) return { state: "signed_out" };
  try {
    const me = await getMe(userId);
    return me.kind_chosen ? { state: "ok", kind: me.kind } : { state: "choose" };
  } catch {
    return { state: "ok", kind: "attendee" };
  }
}
