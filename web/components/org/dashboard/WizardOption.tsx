"use client";

import type { ReactNode } from "react";

/** Big tappable card for one answer in the New video modal (multi-select shows the same dot). */
export function WizardOption({
  label,
  sub,
  on,
  onPick,
  icon,
}: {
  label: string;
  sub: string;
  on: boolean;
  onPick: () => void;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={on}
      className="relative flex min-h-[84px] flex-col justify-end gap-1 rounded-2xl border-[1.5px] p-4 text-left text-white transition-colors md:min-h-[96px]"
      style={{ borderColor: on ? "#FFFFFF" : "#2A2A2A", background: on ? "#1A1A1A" : "#111111" }}
    >
      <span
        aria-hidden="true"
        className="absolute right-3 top-3 h-5 w-5 rounded-full border-[1.5px]"
        style={{ borderColor: on ? "#FFFFFF" : "#2A2A2A", background: on ? "#FFFFFF" : "transparent" }}
      />
      {icon ? <span className="mb-1">{icon}</span> : null}
      <span className="text-lg font-bold">{label}</span>
      <span className="text-[13px] text-[#9A9A9A]">{sub}</span>
    </button>
  );
}

/** Outline of the frame shape (9:16 or 16:9) for the format cards. */
export function AspectIcon({ aspect }: { aspect: "9:16" | "16:9" }) {
  const vertical = aspect === "9:16";
  return (
    <span
      aria-hidden="true"
      className="block rounded-md border-2 border-white"
      style={{ width: vertical ? 18 : 30, height: vertical ? 30 : 18 }}
    />
  );
}
