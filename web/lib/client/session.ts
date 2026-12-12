import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import { isAccount } from "@/lib/auth/account";

type Browser = ReturnType<typeof createClient>;
let client: Browser | null = null;

/** Browser Supabase client, or null when the app has no Supabase env (build/demo without backend). */
export function browserClient(): Browser | null {
  if (!isSupabaseConfigured()) return null;
  client ??= createClient();
  return client;
}

/** Thrown when something needs an account and this browser has none (or only an old anonymous session). */
export class SignedOutError extends Error {
  constructor(message = "Log in to continue.") {
    super(message);
    this.name = "SignedOutError";
  }
}

export type SessionAccount = { userId: string; email: string | null };

/**
 * The account signed in on this browser, read from the stored session: never signs anyone in.
 * Old anonymous sessions (from before accounts, changed 12 Dec at Razvan's request) count as signed out
 * here but are left in place, so sign up can turn that same user into an account (see lib/client/auth.ts).
 */
export async function currentAccount(): Promise<SessionAccount | null> {
  const sb = browserClient();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  const user = data.session?.user;
  if (!user || !isAccount(user)) return null;
  return { userId: user.id, email: user.email ?? null };
}

/**
 * Resolves when this browser holds a signed-in account; rejects with SignedOutError otherwise.
 * (Before 12 Dec this signed visitors in anonymously; it no longer creates sessions.)
 */
export async function ensureSession(): Promise<void> {
  if (!browserClient()) throw new Error("Supabase is not configured");
  if (!(await currentAccount())) throw new SignedOutError();
}

/** Signs out this browser only (other devices stay signed in); works offline. */
export async function signOut(): Promise<void> {
  const sb = browserClient();
  if (sb) await sb.auth.signOut({ scope: "local" });
}
