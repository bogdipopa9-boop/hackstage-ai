"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/client/api";
import {
  LOCATION_LABELS,
  MOBILE_DATA_LABELS,
  useDeviceSettings,
  writeDeviceSettings,
  type LocationPref,
  type MobileDataPref,
} from "@/lib/client/device-settings";
import { fanLogOut } from "@/lib/client/log-out";
import { useMe } from "@/lib/client/me";
import { FAN_SETTINGS_DEFAULTS, fanSettingsFrom, type FanSettings } from "@/lib/fan-settings";
import { ScreenHeader } from "./ScreenHeader";

const GROUP = "overflow-hidden rounded-[18px] border border-[#1F1F1F] bg-[#0C0C0C]";
const LBL = "px-1 pb-2 text-xs font-semibold tracking-[0.08em] text-[#8A8A8A]";
const ROW = "flex items-center gap-3 px-4 py-3.5 text-[15px]";
const SUB = "mt-0.5 block text-xs text-[#8A8A8A]";
const NOTE = "text-[13px] leading-[1.45] text-[#8A8A8A]";

/** One row of a group: a top border except on the first row. */
function Item({ children, first = false }: { children: ReactNode; first?: boolean }) {
  return <div className={first ? "" : "border-t border-[#1A1A1A]"}>{children}</div>;
}

/** The mockup's switch: 46×28, white with a black knob when on, dark grey with a grey knob when off. */
function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="relative h-7 w-[46px] shrink-0 rounded-[14px] p-0 transition-colors disabled:opacity-60"
      style={{ background: on ? "#fff" : "#2a2a2a" }}
    >
      <span
        aria-hidden="true"
        className="absolute top-[3px] h-[22px] w-[22px] rounded-full transition-[left] duration-150"
        style={{ left: on ? 21 : 3, background: on ? "#000" : "#8a8a8a" }}
      />
    </button>
  );
}

function ToggleRow({
  label,
  sub,
  on,
  disabled,
  onChange,
}: {
  label: string;
  sub: string;
  on: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className={ROW}>
      <span className="flex-1">
        {label}
        <span className={SUB}>{sub}</span>
      </span>
      <Switch on={on} label={label} disabled={disabled} onChange={onChange} />
    </div>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#5a5a5a"
      strokeWidth="2.2"
      strokeLinecap="round"
      className={`shrink-0 transition-transform duration-150 ${open ? "rotate-90" : ""}`}
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/** A row with an optional value and a chevron that opens a panel under it. */
function DisclosureRow({
  label,
  value,
  open,
  onToggle,
  children,
}: {
  label: string;
  value?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <button type="button" aria-expanded={open} onClick={onToggle} className={`${ROW} w-full text-left`}>
        <span className="flex-1">{label}</span>
        {value ? <span className="text-[#8A8A8A]">{value}</span> : null}
        <Chevron open={open} />
      </button>
      {open ? <div className="flex flex-col gap-3 px-4 pb-4">{children}</div> : null}
    </>
  );
}

/** A short single-choice list inside an open row. */
function Choices<T extends string>({
  label,
  labels,
  value,
  onChange,
}: {
  label: string;
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col overflow-hidden rounded-xl border border-[#1F1F1F]">
      {(Object.keys(labels) as T[]).map((k, i) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={k === value}
          onClick={() => onChange(k)}
          className={`flex items-center justify-between px-3.5 py-3 text-left text-sm ${i ? "border-t border-[#1A1A1A]" : ""} ${
            k === value ? "text-white" : "text-[#BDBDBD]"
          }`}
        >
          {labels[k]}
          {k === value ? (
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          ) : null}
        </button>
      ))}
    </div>
  );
}

const LANGUAGES = { en: "English" } as const;

type Panel = "language" | "location" | "mobile_data" | "clips" | "terms";

/**
 * /me/settings (FanSettings). Notification and credits toggles are account settings (PUT /api/me,
 * profile columns from 0008); GENERAL is this phone only (localStorage, lib/client/device-settings).
 */
export function SettingsScreen() {
  const router = useRouter();
  const me = useMe((s) => s.me);
  const device = useDeviceSettings();
  const [open, setOpen] = useState<Panel | null>(null);
  const [geoBlocked, setGeoBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  useEffect(() => {
    void useMe.getState().load();
  }, []);

  useEffect(() => {
    if (open !== "location" || typeof navigator === "undefined" || !navigator.permissions) return;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((p) => setGeoBlocked(p.state === "denied"))
      .catch(() => setGeoBlocked(false));
  }, [open]);

  const settings = me ? fanSettingsFrom(me) : FAN_SETTINGS_DEFAULTS;
  const toggle = (panel: Panel) => setOpen((o) => (o === panel ? null : panel));

  // Shows the new value straight away; puts the old one back if the save fails.
  const setSetting = async (key: keyof FanSettings, value: boolean) => {
    const before = useMe.getState().me;
    if (!before) return;
    setSaveMsg(null);
    useMe.setState({ me: { ...before, [key]: value } });
    try {
      await useMe.getState().save({ [key]: value });
    } catch {
      const now = useMe.getState().me;
      if (now) useMe.setState({ me: { ...now, [key]: before[key] } });
      setSaveMsg("Couldn't save that. Try again.");
    }
  };

  const logOut = async () => {
    if (!window.confirm("Log out of CROWDCUT on this device?")) return;
    await fanLogOut();
    router.replace("/");
    router.refresh();
  };

  const deleteAccount = async () => {
    if (!window.confirm("Delete your account and all your clips? This can't be undone.")) return;
    setBusy(true);
    try {
      await api("/api/me", { method: "DELETE" });
      await fanLogOut();
      router.replace("/");
      router.refresh();
    } catch {
      setMsg("Couldn't delete your account. Try again.");
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-[22px] px-4 pb-10 pt-[var(--top)]">
      <ScreenHeader back="/me" title="Settings" />

      {saveMsg ? (
        <div role="status" className="-mb-2 px-1 text-sm text-[#FF6F66]">
          {saveMsg}
        </div>
      ) : null}

      <div>
        <div className={LBL}>NOTIFICATIONS</div>
        <div className={GROUP}>
          <Item first>
            <ToggleRow
              label="Festival is starting"
              sub="A nudge on day 1 to send clips"
              on={settings.notify_festival_start}
              disabled={!me}
              onChange={(v) => void setSetting("notify_festival_start", v)}
            />
          </Item>
          <Item>
            <ToggleRow
              label="New festivals near you"
              sub="At most once a month"
              on={settings.notify_nearby}
              disabled={!me}
              onChange={(v) => void setSetting("notify_nearby", v)}
            />
          </Item>
        </div>
      </div>

      <div>
        <div className={LBL}>IN THE CREDITS</div>
        <div className={GROUP}>
          <Item first>
            <ToggleRow
              label="Show my name"
              sub="Off: you appear as “a fan”"
              on={settings.credit_name}
              disabled={!me}
              onChange={(v) => void setSetting("credit_name", v)}
            />
          </Item>
          <Item>
            <ToggleRow
              label="Show my photo"
              sub="Off: your initial on a plain circle"
              on={settings.credit_photo}
              disabled={!me}
              onChange={(v) => void setSetting("credit_photo", v)}
            />
          </Item>
        </div>
      </div>

      <div>
        <div className={LBL}>GENERAL</div>
        <div className={GROUP}>
          <Item first>
            <DisclosureRow label="Language" value={LANGUAGES.en} open={open === "language"} onToggle={() => toggle("language")}>
              <Choices label="Language" labels={LANGUAGES} value="en" onChange={() => undefined} />
              <p className={NOTE}>More languages are coming.</p>
            </DisclosureRow>
          </Item>
          <Item>
            <DisclosureRow
              label="Location for “closest to you”"
              value={LOCATION_LABELS[device.location]}
              open={open === "location"}
              onToggle={() => toggle("location")}
            >
              <Choices<LocationPref>
                label="Location"
                labels={LOCATION_LABELS}
                value={device.location}
                onChange={(location) => writeDeviceSettings({ location })}
              />
              <p className={NOTE}>
                Your browser asks the first time. The festival list uses your position only while it is open, to put the
                closest festival first; it stays on this phone. Off: the list never asks.
              </p>
              {geoBlocked && device.location !== "off" ? (
                <p className={NOTE}>Your browser blocks location for this site. Allow it in the browser&rsquo;s site settings.</p>
              ) : null}
            </DisclosureRow>
          </Item>
          <Item>
            <DisclosureRow
              label="Upload over mobile data"
              value={MOBILE_DATA_LABELS[device.mobile_data]}
              open={open === "mobile_data"}
              onToggle={() => toggle("mobile_data")}
            >
              <Choices<MobileDataPref>
                label="Upload over mobile data"
                labels={MOBILE_DATA_LABELS}
                value={device.mobile_data}
                onChange={(mobile_data) => writeDeviceSettings({ mobile_data })}
              />
              <p className={NOTE}>Videos can be large. This setting is for this phone only.</p>
            </DisclosureRow>
          </Item>
        </div>
      </div>

      <div>
        <div className={LBL}>ABOUT</div>
        <div className={GROUP}>
          <Item first>
            <DisclosureRow label="How your clips are used" open={open === "clips"} onToggle={() => toggle("clips")}>
              <p className={NOTE}>
                Festivals cut your clips into reels and aftermovies. Your name and photo roll in the credits, unless you turn
                them off above.
              </p>
              <p className={NOTE}>
                Your clips go only to the festival you sent them to. Remove them any time on your profile; videos that are
                already out keep them.
              </p>
            </DisclosureRow>
          </Item>
          <Item>
            <DisclosureRow label="Terms and privacy" open={open === "terms"} onToggle={() => toggle("terms")}>
              <p className={NOTE}>
                Send only clips you filmed yourself. When you send them, you let that festival and CROWDCUT use them in the
                videos they publish; that&rsquo;s the box you tick before sending.
              </p>
              <p className={NOTE}>
                We keep your name, photo, email and clips to make those videos and credit you. Your location never leaves this
                phone. Delete your account below to remove your profile and your clips.
              </p>
            </DisclosureRow>
          </Item>
          <Item>
            <div className={ROW}>
              <span className="flex-1">Are you a festival?</span>
              <Link href="/org" className="text-sm text-[#BDBDBD]">
                List yours
              </Link>
            </div>
          </Item>
        </div>
      </div>

      <div className="mt-auto flex flex-col gap-1 text-center">
        <button type="button" onClick={logOut} className="p-2.5 text-[15px] font-semibold text-white">
          Log out
        </button>
        {msg ? <div className="text-sm text-[#BDBDBD]">{msg}</div> : null}
        <button type="button" disabled={busy} onClick={deleteAccount} className="p-2.5 text-sm text-[#FF6F66]">
          Delete my account
        </button>
        <span className="text-xs text-[#5A5A5A]">CROWDCUT 0.1</span>
      </div>
    </div>
  );
}
