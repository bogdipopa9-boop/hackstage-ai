"use client";

import { useState } from "react";
import type { Theme } from "@/lib/theme/schema";
import { festivalLogo } from "@/lib/theme/v2";
import { LOGO_BOX, logoSize } from "@/lib/client/logo-size";

/**
 * Festival logo (the uploaded logo, then the one scraped from the site: lib/theme/v2.ts), sized like V2Capture: tall marks fill a
 * 248 x 191 box, wide wordmarks sit around 214 px wide. Falls back to the name in the heading font.
 */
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
  const [aspect, setAspect] = useState<number | null>(null);
  const [broken, setBroken] = useState(false);
  if (src && !broken) {
    const size = aspect !== null ? logoSize(aspect) : null;
    // An SVG without intrinsic size reports 0 x 0: logoSize(0) gives the full box, drawn with contain.
    const measure = (img: HTMLImageElement) => {
      const { naturalWidth: w, naturalHeight: h } = img;
      setAspect(w && h ? w / h : 0);
    };
    return (
      <img
        src={src}
        alt={name}
        draggable={false}
        // Cached images can finish loading before hydration, so check once on mount as well.
        ref={(img) => {
          if (img && img.complete && aspect === null) measure(img);
        }}
        onLoad={(e) => measure(e.currentTarget)}
        onError={() => setBroken(true)}
        className={`block object-contain ${className}`}
        style={
          size
            ? { width: size.width, height: size.height }
            : { maxWidth: LOGO_BOX.width, maxHeight: LOGO_BOX.height, opacity: 0 }
        }
      />
    );
  }
  return <div className={`fest-heading text-center text-[40px] leading-none ${className}`}>{name}</div>;
}
