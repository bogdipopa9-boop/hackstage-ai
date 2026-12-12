import type { Profile } from "@/lib/types/db";

// The account-wide toggles on /me/settings (0008_fan_settings.sql), shared by the API, the demo
// profile and everything that renders credits.

export type FanSettings = {
  /** "Festival is starting": a nudge on day 1 to send clips. Stored; nothing sends it yet. */
  notify_festival_start: boolean;
  /** "New festivals near you": at most once a month. Stored; nothing sends it yet. */
  notify_nearby: boolean;
  /** "Show my name": off -> the credits say "a fan". */
  credit_name: boolean;
  /** "Show my photo": off -> no picture in the credits (the initial on a plain circle). */
  credit_photo: boolean;
};

export const FAN_SETTINGS_KEYS = ["notify_festival_start", "notify_nearby", "credit_name", "credit_photo"] as const;

export const FAN_SETTINGS_DEFAULTS: FanSettings = {
  notify_festival_start: true,
  notify_nearby: false,
  credit_name: true,
  credit_photo: true,
};

/** The name the credits use for someone who turned "Show my name" off. */
export const HIDDEN_CREDIT_NAME = "a fan";

type SettingsSource = Partial<Record<keyof FanSettings, unknown>>;

/** Stored values -> settings; anything missing or not a boolean (migration not applied) is the default. */
export function fanSettingsFrom(src: SettingsSource | null | undefined): FanSettings {
  const out = { ...FAN_SETTINGS_DEFAULTS };
  for (const k of FAN_SETTINGS_KEYS) {
    const v = src?.[k];
    if (typeof v === "boolean") out[k] = v;
  }
  return out;
}

type CreditSource = Pick<Profile, "display_name" | "avatar_path" | "credit_name" | "credit_photo">;

/** What the credits show for a profile: "a fan" with "Show my name" off, no photo with "Show my photo" off. */
export function creditedAs(p: CreditSource): { display_name: string | null; avatar_path: string | null } {
  const s = fanSettingsFrom(p);
  return {
    display_name: s.credit_name ? p.display_name : HIDDEN_CREDIT_NAME,
    avatar_path: s.credit_photo ? p.avatar_path : null,
  };
}
