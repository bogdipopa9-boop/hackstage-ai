// Demo-mode fan account (no Supabase): the profile lives in this browser only, and a flag cookie
// (lib/demo/fan-session.ts) says "signed in" so the server can show home instead of the sign-in screen.

import { DEMO_FAN_COOKIE, DEMO_FAN_MAX_AGE, isDemoFanFlag } from "@/lib/demo/fan-session";

const PROFILE_KEY = "crowdcut-demo-me";

export type DemoProfile = {
  email: string | null;
  display_name: string | null;
  notify_email: string | null;
};

const EMPTY: DemoProfile = { email: null, display_name: null, notify_email: null };

export function readDemoProfile(): DemoProfile {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "{}") as Partial<DemoProfile>;
    return {
      email: typeof saved.email === "string" ? saved.email : null,
      display_name: typeof saved.display_name === "string" ? saved.display_name : null,
      notify_email: typeof saved.notify_email === "string" ? saved.notify_email : null,
    };
  } catch {
    return { ...EMPTY };
  }
}

export function writeDemoProfile(profile: DemoProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // private mode: keep it for this page only
  }
}

function setFlag(on: boolean): void {
  if (typeof document === "undefined") return;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = on
    ? `${DEMO_FAN_COOKIE}=1; Path=/; Max-Age=${DEMO_FAN_MAX_AGE}; SameSite=Lax${secure}`
    : `${DEMO_FAN_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}

/** The flag cookie, read in the browser. */
export function isDemoFanSignedIn(): boolean {
  if (typeof document === "undefined") return false;
  const pair = document.cookie.split("; ").find((c) => c.startsWith(`${DEMO_FAN_COOKIE}=`));
  return isDemoFanFlag(pair?.slice(DEMO_FAN_COOKIE.length + 1));
}

/**
 * Demo sign-in / sign-up: any email signs in on this device. Signing in again with the same email
 * keeps the saved name; a different email starts a fresh profile. A name (sign-up) replaces it.
 */
export function demoFanSignIn({ email, name }: { email: string; name?: string }): DemoProfile {
  const saved = readDemoProfile();
  const same = saved.email === email;
  const profile: DemoProfile = {
    email,
    display_name: name ?? (same ? saved.display_name : null),
    notify_email: same ? saved.notify_email : null,
  };
  writeDemoProfile(profile);
  setFlag(true);
  return profile;
}

/** Demo log out: drops the flag; the profile stays so the same email gets its name back. */
export function demoFanSignOut(): void {
  setFlag(false);
}
