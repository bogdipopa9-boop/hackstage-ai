import type { Theme } from "@/lib/theme/schema";
import { festivalAccent } from "@/lib/theme/v2";
import { SECTION_LABEL } from "../styles";

/**
 * The festival's one brand colour (theme.colors.primary): a swatch the organizer can override with
 * a colour input. Notes when the page draws it lighter so it reads on black.
 */
export function ThemeSwatches({
  theme,
  source,
  disabled,
  onChange,
}: {
  theme: Theme;
  source: string;
  disabled?: boolean;
  onChange: (hex: string) => void;
}) {
  const raw = theme.colors.primary.toUpperCase();
  const { accent } = festivalAccent(theme);
  return (
    <div>
      <div className={`${SECTION_LABEL} mb-2.5`}>COLOUR</div>
      <div className="flex items-center gap-3.5">
        <label
          className="relative h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-[14px] border border-[#2A2A2A]"
          style={{ background: raw }}
        >
          <span className="sr-only">Brand colour</span>
          <input
            type="color"
            value={raw.toLowerCase()}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
        <div className="flex min-w-0 flex-col gap-0.5 text-xs">
          <span className="font-mono text-sm text-white">{raw}</span>
          <span className="text-[#8A8A8A]">{source}</span>
          {accent !== raw ? <span className="text-[#6A6A6A]">Shown as {accent} so it reads on black</span> : null}
        </div>
      </div>
      <div className="mt-2 text-xs text-[#6A6A6A]">Tap the swatch to pick your own. Used for the + button, pills and highlights.</div>
    </div>
  );
}
