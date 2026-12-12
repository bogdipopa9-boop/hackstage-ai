// Dashboard tabs (spec 05). Desktop: sidebar Videos / Media inbox / Listing / Theme / Settings + account menu.
// Phone (OrgPhone): bottom bar Videos / Inbox / Look / Settings.

export type DashboardTab = "videos" | "inbox" | "listing" | "theme" | "account";

export const TABS: readonly DashboardTab[] = ["videos", "inbox", "listing", "theme", "account"];

export function parseTab(raw: unknown): DashboardTab {
  return typeof raw === "string" && (TABS as readonly string[]).includes(raw) ? (raw as DashboardTab) : "videos";
}

export const SIDEBAR_TABS: readonly { tab: DashboardTab; label: string }[] = [
  { tab: "videos", label: "Videos" },
  { tab: "inbox", label: "Media inbox" },
  { tab: "listing", label: "Listing" },
  { tab: "theme", label: "Theme" },
  { tab: "account", label: "Settings" },
];

export const PHONE_TABS: readonly { tab: DashboardTab; label: string; icon: string }[] = [
  { tab: "videos", label: "Videos", icon: "M4 6h12v12H4zM16 10l4-2v8l-4-2" },
  { tab: "inbox", label: "Inbox", icon: "M4 4h16v16H4zM4 14h4l2 3h4l2-3h4" },
  {
    tab: "theme",
    label: "Look",
    icon: "M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.6 0-1-.8-1.4-.8-2.4 0-1 .8-1.5 1.8-1.5H17a4 4 0 0 0 4-4c0-4.4-4-8.5-9-8.5zM7.5 11.5h.01M10 7.5h.01M15 7.5h.01",
  },
  { tab: "account", label: "Settings", icon: "M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4" },
];

/** Phone tab that lights up for a tab (Listing lives under Settings on the phone). */
export function phoneTabFor(tab: DashboardTab): DashboardTab {
  return tab === "listing" ? "account" : tab;
}
