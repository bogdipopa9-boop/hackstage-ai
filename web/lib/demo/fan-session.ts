// Demo-mode fan sign-in (no Supabase): a plain "signed in" flag cookie that the browser sets after the
// sign-in screen, so the server can pick the sign-in screen or home at `/` without a flash. Nothing
// secret is in it; the demo profile itself (name, email) stays in this browser's localStorage.

export const DEMO_FAN_COOKIE = "cc_demo_fan";
/** 30 days, in seconds. */
export const DEMO_FAN_MAX_AGE = 30 * 24 * 60 * 60;

/** True when the flag cookie's value says signed in. */
export function isDemoFanFlag(value: string | null | undefined): boolean {
  return value === "1";
}

/** The demo answer to "How are you using CrowdCut?", mirrored into a cookie for the server at `/`. */
export const DEMO_ROLE_COOKIE = "cc_demo_role";

export type DemoKind = "attendee" | "festival";

/** The role cookie's value, or null when missing or not a role. */
export function parseDemoKind(value: string | null | undefined): DemoKind | null {
  return value === "attendee" || value === "festival" ? value : null;
}
