import Link from "next/link";
import type { OwnFestival } from "@/lib/data/festivals";
import { formatDateRange } from "@/lib/client/landing";

/** Where a festival row leads: the setup screen until the first look is done, then the dashboard. */
export function festivalHref(f: Pick<OwnFestival, "id" | "is_published" | "theme_status">): string {
  const settingUp = !f.is_published && f.theme_status !== "ready";
  return settingUp ? `/org/festivals/${f.id}/setup` : `/org/festivals/${f.id}`;
}

function statusText(f: OwnFestival): string {
  if (f.is_published) return "Published";
  if (f.theme_status === "generating") return "Draft · building your look";
  if (f.theme_status === "failed") return "Draft · look needs attention";
  return "Draft";
}

/** One own festival on /org: cover, name, city · dates, published state. */
export function FestivalListRow({ festival: f }: { festival: OwnFestival }) {
  return (
    <Link
      href={festivalHref(f)}
      className="flex items-center gap-4 rounded-[18px] border border-[#1F1F1F] bg-[#0C0C0C] p-3 transition-colors hover:border-[#3A3A3A]"
    >
      <span className="h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-[#141414]">
        {f.cover_url ? <img src={f.cover_url} alt="" className="h-full w-full object-cover" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold">{f.name}</span>
        <span className="mt-0.5 block truncate text-[13px] text-[#8A8A8A]">
          {f.city} · {formatDateRange(f.starts_on, f.ends_on)}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2 text-[13px] text-[#BDBDBD]">
        <span className={`h-2 w-2 rounded-full ${f.is_published ? "bg-white" : "border border-[#5A5A5A]"}`} />
        <span className="hidden sm:inline">{statusText(f)}</span>
      </span>
    </Link>
  );
}
