import { NextResponse, connection, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { configuredAppUrl, isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { getMe } from "@/lib/data/me";
import { redirectOrigin } from "@/lib/api/redirect-origin";
import { safeNext } from "@/lib/client/safe-next";

/**
 * Magic-link landing (spec 05 /org/login). Exchanges the PKCE `code` (or a `token_hash` from a
 * custom email template) for a session cookie, then redirects to `next` (same-origin paths only).
 * First-time organizers (not onboarded) go to /org/welcome.
 */
export async function GET(request: NextRequest) {
  await connection();
  const url = new URL(request.url);
  const origin = redirectOrigin(request.url, configuredAppUrl());
  const next = safeNext(url.searchParams.get("next"), "/org");
  const fail = (reason: string) => NextResponse.redirect(new URL(`/org/login?error=${reason}`, origin));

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
      return NextResponse.redirect(new URL("/org/welcome", origin));
    }
  } catch (err) {
    console.error("auth callback: profile lookup failed", err);
  }
  return NextResponse.redirect(new URL(next, origin));
}
