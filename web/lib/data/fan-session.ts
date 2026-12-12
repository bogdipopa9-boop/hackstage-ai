import { cookies } from "next/headers";
import { isDemoMode } from "@/lib/demo/festivals";
import { DEMO_FAN_COOKIE, isDemoFanFlag } from "@/lib/demo/fan-session";
import { createClient } from "@/lib/supabase/server";

/**
 * Is someone signed in on this request (fan pages)? Request-time: call inside a Suspense boundary.
 * Supabase: a verified, non-anonymous session (anonymous sign-in was removed on 12 Dec; a leftover
 * anonymous session counts as signed out). Demo mode: the cc_demo_fan flag cookie.
 * This only picks a screen; the API routes still check the session on every request.
 */
export async function isFanSignedIn(): Promise<boolean> {
  if (isDemoMode()) return isDemoFanFlag((await cookies()).get(DEMO_FAN_COOKIE)?.value);
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims) return false;
    return !data.claims.is_anonymous;
  } catch {
    return false;
  }
}
