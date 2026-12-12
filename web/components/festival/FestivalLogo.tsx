import type { Theme } from "@/lib/theme/schema";
import { festivalLogo } from "@/lib/theme/v2";

/** Festival logo (theme.logoUrl, then the uploaded logo); falls back to the name in the heading font. */
export function FestivalLogo({
  theme,
  name,
  uploadedLogo,
  className = "",
}: {
  theme: Theme | null;
  name: string;
  uploadedLogo?: string | null;
  className?: string;
}) {
  const src = festivalLogo(theme, uploadedLogo);
  if (src) {
    return <img src={src} alt={name} className={`block max-h-[120px] max-w-[226px] object-contain ${className}`} />;
  }
  return <div className={`fest-heading text-center text-[40px] ${className}`}>{name}</div>;
}
