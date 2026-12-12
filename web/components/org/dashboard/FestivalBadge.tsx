import type { Theme } from "@/lib/theme/schema";
import { festivalLogo } from "@/lib/theme/v2";
import { formatDateRange } from "@/lib/client/landing";

/** The only festival branding on the dashboard: logo (uploaded, else scraped from the site) + name. */
export function FestivalLogoMark({ theme, logoUrl, name, size = 38 }: { theme: Theme | null; logoUrl: string | null; name: string; size?: number }) {
  const src = festivalLogo(theme, logoUrl);
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[#0A0A0A] text-sm font-bold"
      style={{ width: size, height: size }}
    >
      {src ? <img src={src} alt={`${name} logo`} className="h-full w-full object-contain p-1" /> : name.trim()[0]?.toUpperCase()}
    </span>
  );
}

export function festivalDates(startsOn: string, endsOn: string): string {
  const year = endsOn.slice(0, 4);
  const range = formatDateRange(startsOn, endsOn);
  return startsOn.slice(0, 4) === year ? `${range} ${year}` : range;
}
