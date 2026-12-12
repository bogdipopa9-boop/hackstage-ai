import Link from "next/link";
import type { ReactNode } from "react";

export const SQUARE_BTN =
  "flex h-10 w-10 items-center justify-center rounded-xl border border-[#2A2A2A] bg-[#141414]";

/** Neutral top bar: back button, centered title, optional right slot. */
export function ScreenHeader({ back, title, right }: { back: string; title: string; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <Link href={back} aria-label="Back" className={SQUARE_BTN}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </Link>
      <span className="text-base font-semibold">{title}</span>
      {right ?? <span className="w-10" />}
    </div>
  );
}
