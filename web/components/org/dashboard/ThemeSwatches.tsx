import type { Theme } from "@/lib/theme/schema";
import { SWATCHES } from "@/lib/client/theme-edit";
import { SECTION_LABEL } from "../styles";

/** Background, primary, text, surface with hex (the festival's colors, shown as data). */
export function ThemeSwatches({ theme }: { theme: Theme }) {
  return (
    <div>
      <div className={`${SECTION_LABEL} mb-2.5`}>COLORS</div>
      <div className="flex flex-wrap gap-3.5">
        {SWATCHES.map((s) => (
          <div key={s.key} className="flex flex-col gap-1.5 text-xs text-[#BDBDBD]">
            <span
              className="h-14 w-14 rounded-[14px] border border-[#2A2A2A]"
              style={{ background: theme.colors[s.key] }}
              aria-hidden="true"
            />
            {s.label}
            <span className="font-mono text-[#6A6A6A]">{theme.colors[s.key].toUpperCase()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
