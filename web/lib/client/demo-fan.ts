// Demo-mode fan account (no Supabase): the profile lives in this browser only, and a flag cookie
// (lib/demo/fan-session.ts) says "signed in" so the server can show home instead of the sign-in screen.

import {
  DEMO_FAN_COOKIE,
  DEMO_FAN_MAX_AGE,
  DEMO_ROLE_COOKIE,
  isDemoFanFlag,
  parseDemoKind,
  type DemoKind,
} from "@/lib/demo/fan-session";
import { FAN_SETTINGS_DEFAULTS, fanSettingsFrom, type FanSettings } from "@/lib/fan-settings";

const PROFILE_KEY = "crowdcut-demo-me";

export type DemoProfile = {
  email: string | null;
  display_name: string | null;
  notify_email: string | null;
  /** "How are you using CrowdCut?" answer; null until chosen. */
  kind: DemoKind | null;
  /** The /me/settings toggles. */
  settings: FanSettings;
};

const EMPTY: DemoProfile = {
  email: null,
  display_name: null,
  notify_email: null,
  kind: null,
  settings: { ...FAN_SETTINGS_DEFAULTS },
};

export function readDemoProfile(): DemoProfile {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "{}") as Partial<DemoProfile>;
    return {
      email: typeof saved.email === "string" ? saved.email : null,
      display_name: typeof saved.display_name === "string" ? saved.display_name : null,
      notify_email: typeof saved.notify_email === "string" ? saved.notify_email : null,
      kind: parseDemoKind(saved.kind),
      settings: fanSettingsFrom(saved.settings),
    };
  } catch {
    return { ...EMPTY, settings: { ...FAN_SETTINGS_DEFAULTS } };
  }
}

export function writeDemoProfile(profile: DemoProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // private mode: keep it for this page only
  }
}

function setCookie(name: string, value: string | null): void {
  if (typeof document === "undefined") return;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = value
    ? `${name}=${value}; Path=/; Max-Age=${DEMO_FAN_MAX_AGE}; SameSite=Lax${secure}`
    : `${name}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  return document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

/** The flag cookie, read in the browser. */
export function isDemoFanSignedIn(): boolean {
  return isDemoFanFlag(readCookie(DEMO_FAN_COOKIE));
}

/** The demo role for the signed-in demo account, or null when not chosen yet. */
export function demoKind(): DemoKind | null {
  return parseDemoKind(readCookie(DEMO_ROLE_COOKIE));
}

/** Remembers the demo answer (profile + cookie), like the demo sign-in itself. */
export function setDemoKind(kind: DemoKind): void {
  writeDemoProfile({ ...readDemoProfile(), kind });
  setCookie(DEMO_ROLE_COOKIE, kind);
}

/**
 * Demo sign-in / sign-up: any email signs in on this device. Signing in again with the same email
 * keeps the saved name, role and settings; a different email starts a fresh profile. A name (sign-up) replaces it.
 */
export function demoFanSignIn({ email, name }: { email: string; name?: string }): DemoProfile {
  const saved = readDemoProfile();
  const same = saved.email === email;
  const profile: DemoProfile = {
    email,
    display_name: name ?? (same ? saved.display_name : null),
    notify_email: same ? saved.notify_email : null,
    kind: same ? saved.kind : null,
    settings: same ? saved.settings : { ...FAN_SETTINGS_DEFAULTS },
  };
  writeDemoProfile(profile);
  setCookie(DEMO_FAN_COOKIE, "1");
  setCookie(DEMO_ROLE_COOKIE, profile.kind);
  return profile;
}

/** Demo log out: drops the cookies; the profile stays so the same email gets its name and role back. */
export function demoFanSignOut(): void {
  setCookie(DEMO_FAN_COOKIE, null);
  setCookie(DEMO_ROLE_COOKIE, null);
}
