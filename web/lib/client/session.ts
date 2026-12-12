import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";

type Browser = ReturnType<typeof createClient>;
let client: Browser | null = null;
let pending: Promise<void> | null = null;

/** Browser Supabase client, or null when the app has no Supabase env (build/demo without backend). */
export function browserClient(): Browser | null {
  if (!isSupabaseConfigured()) return null;
  client ??= createClient();
  return client;
}

/** Attendees sign in anonymously on first visit so the profile sticks to the device (spec 07). */
export function ensureSession(): Promise<void> {
  const sb = browserClient();
  if (!sb) return Promise.reject(new Error("Supabase is not configured"));
  pending ??= (async () => {
    const { data } = await sb.auth.getSession();
    if (data.session) return;
    const { error } = await sb.auth.signInAnonymously();
    if (error) throw error;
  })().catch((err) => {
    pending = null;
    throw err;
  });
  return pending;
}

export async function signOut(): Promise<void> {
  const sb = browserClient();
  pending = null;
  if (sb) await sb.auth.signOut();
}
