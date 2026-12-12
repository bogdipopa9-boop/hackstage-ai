// Demo-mode organizer sign-in (no Supabase): any email signs in on this device. The email lives in
// an httpOnly cookie set by POST /api/demo/login; nothing here is used when Supabase is configured.

import { cookies } from "next/headers";
import { z } from "zod";
import type { Me } from "@/lib/data/me";
import { FAN_SETTINGS_DEFAULTS } from "@/lib/fan-settings";
import type { Profile } from "@/lib/types/db";

export const DEMO_ORG_COOKIE = "cc_demo_org";
export const DEMO_ORG_USER_ID = "demo-organizer";
/** 7 days, in seconds. */
export const DEMO_ORG_MAX_AGE = 7 * 24 * 60 * 60;

export const demoLoginSchema = z.object({ email: z.string().trim().toLowerCase().pipe(z.email().max(254)) });

/** The signed-in demo email from the cookie value, or null when missing or not an email. */
export function parseDemoEmail(value: string | null | undefined): string | null {
  if (!value) return null;
  const r = demoLoginSchema.safeParse({ email: value });
  return r.success ? r.data.email : null;
}

function displayName(email: string): string {
  return email.split("@")[0] || email;
}

/** The demo organizer's profile: a festival account, onboarded, owner of the demo festivals. */
export function demoOrgMe(email: string): Me {
  return {
    id: DEMO_ORG_USER_ID,
    kind: "festival",
    display_name: displayName(email),
    avatar_url: null,
    notify_email: null,
    role: "owner",
    onboarded: true,
    kind_chosen: true,
    ...FAN_SETTINGS_DEFAULTS,
  };
}

/** The same account as a profiles row (for the API auth helpers). */
export function demoOrgProfile(email: string): Profile {
  return {
    id: DEMO_ORG_USER_ID,
    kind: "festival",
    display_name: displayName(email),
    avatar_path: null,
    notify_email: null,
    role: "owner",
    onboarded_at: "2026-12-12T00:00:00.000Z",
    kind_chosen_at: "2026-12-12T00:00:00.000Z",
    created_at: "2026-12-12T00:00:00.000Z",
  };
}

/** Cookie options: httpOnly, Lax, 7 days, `secure` when the request came over https. */
export function demoCookieOptions(req: Request) {
  const https = new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  return { httpOnly: true, sameSite: "lax" as const, secure: https, path: "/", maxAge: DEMO_ORG_MAX_AGE };
}

/** Reads the demo email from the request cookies (route handlers and server components; request-time). */
export async function readDemoEmail(): Promise<string | null> {
  return parseDemoEmail((await cookies()).get(DEMO_ORG_COOKIE)?.value);
}
