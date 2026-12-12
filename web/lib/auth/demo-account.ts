// Demo mode (no Supabase): the "account" is a profile in this browser's localStorage. Sign up and log in
// keep the name and email only; the password is length-checked by the form and then dropped, never stored.
// Log out removes the key. Pure functions over a Storage-like object so they can be tested.

import type { Me } from "@/lib/data/me";
import type { UpdateMeInput } from "@/lib/validation/me";

/** Same key as before accounts existed; an old value without an email counts as signed out. */
export const DEMO_ACCOUNT_KEY = "crowdcut-demo-me";

export type DemoAccount = {
  email: string;
  display_name: string | null;
  notify_email: string | null;
  onboarded: boolean;
};

type ReadStore = Pick<Storage, "getItem">;
type WriteStore = Pick<Storage, "setItem" | "removeItem">;

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

export function parseDemoAccount(raw: string | null): DemoAccount | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const email = str(o.email);
  if (!email) return null;
  return {
    email,
    display_name: str(o.display_name),
    notify_email: str(o.notify_email),
    onboarded: o.onboarded === true,
  };
}

export function readDemoAccount(store: ReadStore | null): DemoAccount | null {
  try {
    return parseDemoAccount(store?.getItem(DEMO_ACCOUNT_KEY) ?? null);
  } catch {
    return null; // storage blocked (private mode)
  }
}

/** Only these four fields are written: never a password. */
export function writeDemoAccount(store: WriteStore | null, a: DemoAccount): void {
  const safe: DemoAccount = { email: a.email, display_name: a.display_name, notify_email: a.notify_email, onboarded: a.onboarded };
  try {
    store?.setItem(DEMO_ACCOUNT_KEY, JSON.stringify(safe));
  } catch {
    // private mode: the account lasts for this page only
  }
}

export function clearDemoAccount(store: WriteStore | null): void {
  try {
    store?.removeItem(DEMO_ACCOUNT_KEY);
  } catch {
    // nothing to clear
  }
}

/** New demo account: the welcome steps (who are you, photo) still follow. */
export function demoSignUp(input: { name: string; email: string }): DemoAccount {
  return { email: input.email, display_name: input.name, notify_email: null, onboarded: false };
}

/** Same email as the saved one: restore it. Otherwise a fresh profile (nothing is kept after log out). */
export function demoLogIn(saved: DemoAccount | null, email: string): DemoAccount {
  if (saved && saved.email === email) return saved;
  return { email, display_name: null, notify_email: null, onboarded: true };
}

export function applyDemoPatch(a: DemoAccount, patch: UpdateMeInput): DemoAccount {
  const next = { ...a };
  if (patch.display_name !== undefined) next.display_name = patch.display_name;
  if ("notify_email" in patch) next.notify_email = patch.notify_email ?? null;
  if (patch.onboarded) next.onboarded = true;
  return next;
}

export function demoMe(a: DemoAccount): Me {
  return {
    id: "demo",
    kind: "attendee",
    display_name: a.display_name,
    avatar_url: null,
    notify_email: a.notify_email,
    role: null,
    onboarded: a.onboarded,
  };
}
