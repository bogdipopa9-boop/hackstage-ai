"use client";

import type { CSSProperties, ReactNode } from "react";
import type { Theme } from "@/lib/theme/schema";
import { FestivalCapture, type CaptureFestival } from "@/components/festival/FestivalCapture";

const W = 390;
const H = 844;

/**
 * Phone frame around the real v2 festival screen (FestivalCapture preview) rendered at 390x844 and
 * scaled to `width`. `children` replaces the screen (setup skeleton). `--top` is pinned to the mockup's
 * 54 px status bar so the top row sits where it does on a phone.
 */
export function PhonePreview({
  festival,
  theme,
  width = 300,
  children,
  label,
}: {
  festival: CaptureFestival;
  theme: Theme | null;
  width?: number;
  children?: ReactNode;
  label?: string;
}) {
  const scale = width / W;
  return (
    <div className="flex flex-col items-center gap-3">
      <div
        className="relative overflow-hidden rounded-[40px] border-8 border-[#1F1F1F] bg-black"
        style={{ width: width + 16, height: H * scale + 16 }}
      >
        <div className="absolute left-0 top-0 origin-top-left" style={{ width: W, height: H, transform: `scale(${scale})`, "--top": "54px" } as CSSProperties}>
          {children ?? (
            <div className="fest-fade h-full w-full" inert>
              <FestivalCapture festival={festival} theme={theme} preview />
            </div>
          )}
        </div>
      </div>
      {label ? <div className="text-[13px] text-[#8A8A8A]">{label}</div> : null}
    </div>
  );
}
