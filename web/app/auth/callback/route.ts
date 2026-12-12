import { NextResponse, connection, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { getMe } from "@/lib/data/me";
import { safeNext } from "@/lib/client/safe-next";
import { loginHref } from "@/lib/auth/routing";

/**
 * Landing of every auth email (since 12 Dec: sign-up confirmation, the anonymous-upgrade email change and
 * "Email me a link"). Exchanges the PKCE `code` (or a `token_hash` from a custom email template) for a
 * session cookie, then redirects to `next` (same-origin paths only). Festival accounts that still have to
 * do the organizer onboarding go to /org/welcome. A failed link goes to the log-in screen with a message.
 */
export async function GET(request: NextRequest) {
  await connection();
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"), "/");
  const fail = (reason: string) => NextResponse.redirect(new URL(loginHref(null, { error: reason }), url.origin));

  if (!isSupabaseConfigured()) return fail("unconfigured");

  const supabase = await createClient();
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  let userId: string | null = null;
  if (code) {
    const flowId = url.searchParams.get("sb_flow_id");
    const { data, error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (error) return fail("link");
    userId = data.user?.id ?? null;
  } else if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return fail("link");
    userId = data.user?.id ?? null;
  } else {
    return fail("link");
  }
  if (!userId) return fail("link");

  try {
    const me = await getMe(userId);
    if (me.kind === "festival" && !me.onboarded) {
      return NextResponse.redirect(new URL("/org/welcome", url.origin));
    }
  } catch (err) {
    console.error("auth callback: profile lookup failed", err);
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
