"use client";

import type { Theme } from "@/lib/theme/schema";
import { PHONE_TABS, phoneTabFor, type DashboardTab } from "@/lib/client/dashboard-tabs";
import { FestivalLogoMark } from "./FestivalBadge";

/** Phone header (OrgPhone): festival logo + name + Live / Draft. */
export function PhoneHeader({
  festival,
  theme,
}: {
  festival: { name: string; logo_url: string | null; is_published: boolean };
  theme: Theme | null;
}) {
  return (
    <div className="mb-5 flex items-center gap-2.5 md:hidden">
      <FestivalLogoMark theme={theme} logoUrl={festival.logo_url} name={festival.name} size={36} />
      <span className="min-w-0 flex-1 truncate text-[17px] font-bold">{festival.name}</span>
      <span className="text-xs text-[#8A8A8A]">{festival.is_published ? "Live" : "Draft"}</span>
      <span className={`h-[7px] w-[7px] rounded-full ${festival.is_published ? "bg-white" : "border border-[#5A5A5A]"}`} />
    </div>
  );
}

/** Phone bottom bar: Videos / Inbox / Look / Settings (solid, neutral; no glass effects). */
export function PhoneTabBar({ tab, onTab }: { tab: DashboardTab; onTab: (t: DashboardTab) => void }) {
  const active = phoneTabFor(tab);
  return (
    <nav
      aria-label="Dashboard sections"
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-6 pb-[max(16px,env(safe-area-inset-bottom))] md:hidden"
    >
      <div className="flex h-14 w-full max-w-[340px] rounded-[20px] border border-[#2A2A2A] bg-[#141414] p-[3px] shadow-[0_12px_34px_rgba(0,0,0,0.55)]">
        {PHONE_TABS.map((t) => {
          const on = active === t.tab;
          return (
            <button
              key={t.tab}
              type="button"
              aria-current={on ? "page" : undefined}
              onClick={() => onTab(t.tab)}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[17px] text-[10px] font-semibold ${
                on ? "bg-[#262626] text-white" : "text-[#8A8A8A]"
              }`}
            >
              <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d={t.icon} />
              </svg>
              {t.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
