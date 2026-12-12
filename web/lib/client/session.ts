import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import { demoFanSignOut, isDemoFanSignedIn } from "./demo-fan";

type Browser = ReturnType<typeof createClient>;
let client: Browser | null = null;

/** Browser Supabase client, or null when the app has no Supabase env (build/demo without backend). */
export function browserClient(): Browser | null {
  if (!isSupabaseConfigured()) return null;
  client ??= createClient();
  return client;
}

/** No session: the screen sends the visitor to the sign-in screen (`/?next=<here>`). */
export class SignedOutError extends Error {
  constructor() {
    super("Signed out");
    this.name = "SignedOutError";
  }
}

/**
 * Resolves when a (non-anonymous) session exists, otherwise rejects with SignedOutError.
 * Since 12 Dec there is no automatic anonymous sign-in: fans sign in with email + password at `/`.
 */
export async function ensureSession(): Promise<void> {
  const sb = browserClient();
  if (!sb) throw new Error("Supabase is not configured");
  const { data } = await sb.auth.getSession();
  if (!data.session || data.session.user.is_anonymous) throw new SignedOutError();
}

/** Signed in on this device? Supabase session, or the demo flag cookie in demo mode. */
export async function hasSession(): Promise<boolean> {
  const sb = browserClient();
  if (!sb) return isDemoFanSignedIn();
  try {
    await ensureSession();
    return true;
  } catch {
    return false;
  }
}

/** Ends the Supabase session, or drops the demo fan flag in demo mode. */
export async function signOut(): Promise<void> {
  const sb = browserClient();
  if (sb) await sb.auth.signOut();
  else demoFanSignOut();
}
