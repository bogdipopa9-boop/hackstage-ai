// Festival switcher on the dashboard (spec 05): the current-festival box opens a list of all the
// organizer's festivals; picking one opens its dashboard on the same tab.

import type { OwnFestival } from "@/lib/data/festivals";
import { festivalLogo, parseTheme } from "@/lib/theme/v2";
import type { DashboardTab } from "./dashboard-tabs";

/** What the switcher needs per festival (keeps the full rows, theme + line-up, off the client). */
export type SwitcherFestival = Pick<OwnFestival, "id" | "name" | "starts_on" | "ends_on" | "is_published" | "theme_status"> & {
  logo: string | null;
};

export function toSwitcherFestival(f: OwnFestival): SwitcherFestival {
  return {
    id: f.id,
    name: f.name,
    starts_on: f.starts_on,
    ends_on: f.ends_on,
    is_published: f.is_published,
    theme_status: f.theme_status,
    logo: festivalLogo(parseTheme(f.theme), f.logo_url),
  };
}

/** Where a festival leads: the setup screen until the first look is done, then the dashboard. */
export function festivalHref(f: Pick<OwnFestival, "id" | "is_published" | "theme_status">): string {
  const settingUp = !f.is_published && f.theme_status !== "ready";
  return settingUp ? `/org/festivals/${f.id}/setup` : `/org/festivals/${f.id}`;
}

/** Switcher target: the festival's dashboard on the tab open now (Videos is the bare URL); setup has no tabs. */
export function switchHref(f: Pick<OwnFestival, "id" | "is_published" | "theme_status">, tab: DashboardTab): string {
  const href = festivalHref(f);
  return href.endsWith("/setup") || tab === "videos" ? href : `${href}?tab=${tab}`;
}

/**
 * The switcher's list: every own festival in list order, the current one marked. The current
 * festival always shows (with its live name / logo) even if the list failed to load or is stale.
 */
export function switcherItems(
  festivals: readonly SwitcherFestival[],
  current: SwitcherFestival,
): (SwitcherFestival & { current: boolean })[] {
  const items = festivals.map((f) => (f.id === current.id ? { ...current, current: true } : { ...f, current: false }));
  return items.some((f) => f.current) ? items : [{ ...current, current: true }, ...items];
}
