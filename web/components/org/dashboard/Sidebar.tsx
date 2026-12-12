"use client";

import Link from "next/link";
import type { Me } from "@/lib/data/me";
import type { Theme } from "@/lib/theme/schema";
import { SIDEBAR_TABS, type DashboardTab } from "@/lib/client/dashboard-tabs";
import type { SwitcherFestival } from "@/lib/client/festival-switcher";
import { formatCount } from "@/lib/client/media-filter";
import { AccountMenu } from "./AccountMenu";
import { FestivalLogoMark, festivalDates } from "./FestivalBadge";
import { FestivalSwitcher } from "./FestivalSwitcher";
import { ChevronDown } from "./icons";

/** Desktop sidebar (OrgDashboard): wordmark, festival switcher (logo + name), tabs with counts, account menu. */
export function Sidebar({
  festival,
  theme,
  festivals,
  current,
  tab,
  counts,
  me,
  email,
  onTab,
}: {
  festival: { name: string; logo_url: string | null; starts_on: string; ends_on: string; is_published: boolean };
  theme: Theme | null;
  festivals: readonly SwitcherFestival[];
  current: SwitcherFestival;
  tab: DashboardTab;
  counts: Partial<Record<DashboardTab, number>>;
  me: Me;
  email: string | null;
  onTab: (t: DashboardTab) => void;
}) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[250px] shrink-0 flex-col gap-7 border-r border-[#1F1F1F] px-[18px] pb-3 pt-7 md:flex">
      <Link href="/org" className="px-2 text-lg font-bold uppercase tracking-[0.04em]">
        CROWDCUT
      </Link>
      <FestivalSwitcher
        festivals={festivals}
        current={current}
        tab={tab}
        className="flex w-full items-center gap-2.5 rounded-[14px] border border-[#2A2A2A] bg-[#141414] p-2.5 text-left hover:border-[#3A3A3A] aria-expanded:border-[#3A3A3A]"
      >
        <FestivalLogoMark theme={theme} logoUrl={festival.logo_url} name={festival.name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{festival.name}</span>
          <span className="block truncate text-xs text-[#8A8A8A]">
            {festival.is_published ? "Live" : "Draft"} · {festivalDates(festival.starts_on, festival.ends_on)}
          </span>
        </span>
        <ChevronDown />
      </FestivalSwitcher>
      <nav aria-label="Dashboard" className="flex flex-col gap-0.5">
        {SIDEBAR_TABS.map((t) => {
          const on = tab === t.tab;
          const n = counts[t.tab];
          return (
            <button
              key={t.tab}
              type="button"
              aria-current={on ? "page" : undefined}
              onClick={() => onTab(t.tab)}
              className={`flex h-10 items-center justify-between rounded-[10px] px-3 text-left text-sm font-semibold ${
                on ? "bg-[#1A1A1A] text-white" : "text-[#9A9A9A] hover:text-white"
              }`}
            >
              {t.label}
              {n !== undefined ? <span className="text-xs text-[#8A8A8A]">{formatCount(n)}</span> : null}
            </button>
          );
        })}
      </nav>
      <AccountMenu me={me} email={email} onSettings={() => onTab("account")} />
    </aside>
  );
}
