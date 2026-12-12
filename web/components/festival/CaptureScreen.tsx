"use client";

import { FestivalCapture } from "./FestivalCapture";
import { useFestival } from "./FestivalProvider";

/** /f/[slug]: the v2 "Before filming" screen, full viewport. */
export function CaptureScreen() {
  const { festival, theme, ended } = useFestival();
  return (
    <div className="h-dvh min-h-[560px]">
      <FestivalCapture festival={festival} theme={theme} ended={ended} />
    </div>
  );
}
