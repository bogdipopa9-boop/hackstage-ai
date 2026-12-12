import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEVICE_SETTINGS_DEFAULTS,
  parseDeviceSettings,
  readDeviceSettings,
  writeDeviceSettings,
} from "@/lib/client/device-settings";
import { readDemoProfile } from "@/lib/client/demo-fan";
import { useMe } from "@/lib/client/me";
import { creditedAs, FAN_SETTINGS_DEFAULTS, fanSettingsFrom, HIDDEN_CREDIT_NAME } from "@/lib/fan-settings";
import { updateMeSchema } from "@/lib/validation/me";

// /me/settings: account toggles (profile columns from 0008, demo profile in localStorage) and the
// settings that belong to this phone (localStorage).

function fakeBrowser() {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal("window", { location: { protocol: "http:" } });
  vi.stubGlobal("document", { cookie: "cc_demo_fan=1" });
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("fanSettingsFrom", () => {
  it("defaults: festival nudge on, nearby off, name and photo shown", () => {
    expect(fanSettingsFrom(undefined)).toEqual({
      notify_festival_start: true,
      notify_nearby: false,
      credit_name: true,
      credit_photo: true,
    });
  });
  it("keeps stored booleans and ignores anything else (columns missing before 0008)", () => {
    expect(fanSettingsFrom({ credit_name: false, notify_nearby: true, credit_photo: null })).toEqual({
      ...FAN_SETTINGS_DEFAULTS,
      credit_name: false,
      notify_nearby: true,
    });
  });
});

describe("creditedAs", () => {
  const ana = { display_name: "Ana", avatar_path: "u1/a.jpg" };
  it("shows name and photo by default and when the columns are missing", () => {
    expect(creditedAs(ana)).toEqual({ display_name: "Ana", avatar_path: "u1/a.jpg" });
    expect(creditedAs({ ...ana, credit_name: true, credit_photo: true })).toEqual({ display_name: "Ana", avatar_path: "u1/a.jpg" });
  });
  it("Show my name off -> \"a fan\"; Show my photo off -> no picture", () => {
    expect(creditedAs({ ...ana, credit_name: false })).toEqual({ display_name: HIDDEN_CREDIT_NAME, avatar_path: "u1/a.jpg" });
    expect(creditedAs({ ...ana, credit_photo: false })).toEqual({ display_name: "Ana", avatar_path: null });
    expect(creditedAs({ display_name: null, avatar_path: null, credit_name: false, credit_photo: false })).toEqual({
      display_name: "a fan",
      avatar_path: null,
    });
  });
});

describe("updateMeSchema settings", () => {
  it("accepts the four toggles as booleans only", () => {
    expect(updateMeSchema.safeParse({ credit_name: false, credit_photo: true }).success).toBe(true);
    expect(updateMeSchema.safeParse({ notify_festival_start: false, notify_nearby: true }).success).toBe(true);
    expect(updateMeSchema.safeParse({ credit_name: "no" }).success).toBe(false);
    expect(updateMeSchema.safeParse({ notify_nearby: 1 }).success).toBe(false);
  });
});

describe("demo mode settings", () => {
  beforeEach(() => {
    fakeBrowser();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    useMe.getState().reset();
  });

  it("load has the defaults; save keeps toggles on this device", async () => {
    expect(await useMe.getState().load()).toMatchObject(FAN_SETTINGS_DEFAULTS);
    const me = await useMe.getState().save({ credit_name: false, notify_nearby: true });
    expect(me).toMatchObject({ credit_name: false, notify_nearby: true, credit_photo: true });
    expect(readDemoProfile().settings).toEqual({ ...FAN_SETTINGS_DEFAULTS, credit_name: false, notify_nearby: true });
    expect(await useMe.getState().load()).toMatchObject({ credit_name: false, notify_nearby: true });
  });
});

describe("device settings", () => {
  it("parse: defaults for missing, broken or unknown values", () => {
    expect(parseDeviceSettings(null)).toEqual(DEVICE_SETTINGS_DEFAULTS);
    expect(parseDeviceSettings("{oops")).toEqual(DEVICE_SETTINGS_DEFAULTS);
    expect(parseDeviceSettings("[1]")).toEqual(DEVICE_SETTINGS_DEFAULTS);
    expect(parseDeviceSettings(JSON.stringify({ mobile_data: "never", location: "always" }))).toEqual(DEVICE_SETTINGS_DEFAULTS);
    expect(parseDeviceSettings(JSON.stringify({ mobile_data: "wifi", location: "off" }))).toEqual({
      mobile_data: "wifi",
      location: "off",
    });
  });

  it("write keeps the other value and returns a stable snapshot until it changes", () => {
    const store = fakeBrowser();
    expect(readDeviceSettings()).toEqual(DEVICE_SETTINGS_DEFAULTS);
    writeDeviceSettings({ location: "off" });
    const a = readDeviceSettings();
    expect(a).toEqual({ mobile_data: "ask", location: "off" });
    expect(readDeviceSettings()).toBe(a);
    writeDeviceSettings({ mobile_data: "always" });
    expect(readDeviceSettings()).toEqual({ mobile_data: "always", location: "off" });
    expect(JSON.parse(store.get("crowdcut-device-settings")!)).toEqual({ mobile_data: "always", location: "off" });
  });
});
