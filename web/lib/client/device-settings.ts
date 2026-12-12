import { useSyncExternalStore } from "react";

// Settings that belong to this phone, not the account (/me/settings GENERAL): kept in localStorage.

/** "Upload over mobile data". Stored only: the upload flow does not read it yet. */
export type MobileDataPref = "ask" | "always" | "wifi";
/** "Location for closest to you": off -> the landing list never asks the browser for the position. */
export type LocationPref = "while_using" | "off";

export type DeviceSettings = { mobile_data: MobileDataPref; location: LocationPref };

export const DEVICE_SETTINGS_DEFAULTS: DeviceSettings = { mobile_data: "ask", location: "while_using" };

export const MOBILE_DATA_LABELS: Record<MobileDataPref, string> = {
  ask: "Ask first",
  always: "Always",
  wifi: "Wi‑Fi only",
};

export const LOCATION_LABELS: Record<LocationPref, string> = {
  while_using: "While using",
  off: "Off",
};

const KEY = "crowdcut-device-settings";

/** Stored value -> settings; anything missing or unexpected is the default. */
export function parseDeviceSettings(raw: string | null): DeviceSettings {
  let v: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) v = parsed as Record<string, unknown>;
  } catch {
    // fall through to the defaults
  }
  return {
    mobile_data:
      typeof v.mobile_data === "string" && v.mobile_data in MOBILE_DATA_LABELS
        ? (v.mobile_data as MobileDataPref)
        : DEVICE_SETTINGS_DEFAULTS.mobile_data,
    location:
      typeof v.location === "string" && v.location in LOCATION_LABELS
        ? (v.location as LocationPref)
        : DEVICE_SETTINGS_DEFAULTS.location,
  };
}

// Browser-only below (localStorage may be missing or throw in private mode: then the value lives in
// memory for this page).

let memory: string | null = null;
let cachedRaw: string | null | undefined;
let cached: DeviceSettings = DEVICE_SETTINGS_DEFAULTS;
const listeners = new Set<() => void>();

function readRaw(): string | null {
  if (memory !== null) return memory;
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Current settings; the same object until they change (a stable snapshot for useSyncExternalStore). */
export function readDeviceSettings(): DeviceSettings {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parseDeviceSettings(raw);
  }
  return cached;
}

export function writeDeviceSettings(patch: Partial<DeviceSettings>): DeviceSettings {
  const raw = JSON.stringify({ ...readDeviceSettings(), ...patch });
  try {
    localStorage.setItem(KEY, raw);
    memory = null;
  } catch {
    memory = raw;
  }
  listeners.forEach((l) => l());
  return readDeviceSettings();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/** Device settings for a client component; the defaults while rendering on the server. */
export function useDeviceSettings(): DeviceSettings {
  return useSyncExternalStore(subscribe, readDeviceSettings, () => DEVICE_SETTINGS_DEFAULTS);
}
