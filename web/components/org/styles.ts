// Neutral CROWDCUT tokens for /org/* (spec 05 "Shared UI rules"): black/white, squircle radii, no accents.

export const BTN_PRIMARY =
  "inline-flex h-[52px] items-center justify-center gap-2 rounded-[14px] bg-white px-5 text-base font-semibold text-black transition-opacity disabled:cursor-not-allowed disabled:opacity-40";
export const BTN_SECONDARY =
  "inline-flex h-12 items-center justify-center gap-2 rounded-[14px] border border-[#2A2A2A] bg-[#141414] px-[18px] text-[15px] font-semibold text-white transition-colors hover:border-[#4A4A4A] disabled:cursor-not-allowed disabled:opacity-40";
/** Dashboard-size buttons (40 px). */
export const BTN =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#2A2A2A] bg-[#141414] px-4 text-sm font-semibold text-white transition-colors hover:border-[#4A4A4A] disabled:cursor-not-allowed disabled:opacity-40";
export const BTN_WHITE =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white bg-white px-4 text-sm font-semibold text-black transition-opacity disabled:cursor-not-allowed disabled:opacity-40";

export const INPUT =
  "h-12 w-full min-w-0 rounded-xl border border-[#2A2A2A] bg-[#141414] px-3.5 text-[15px] text-white outline-none placeholder:text-[#6A6A6A] focus:border-[#5A5A5A] [color-scheme:dark]";
export const FIELD = "flex min-w-0 flex-col gap-2 text-[13px] text-[#9A9A9A]";
export const SECTION_LABEL = "text-[13px] font-semibold tracking-[0.04em] text-[#8A8A8A]";
export const CARD = "rounded-[20px] border border-[#1F1F1F] bg-[#0C0C0C]";
export const ERROR_TEXT = "text-[13px] text-[#FF6F66]";

/** Chip / segmented option (tags radius 8-10). */
export function chip(on: boolean): string {
  return on
    ? "rounded-[10px] border border-white bg-white px-3.5 py-2 text-sm font-semibold text-black"
    : "rounded-[10px] border border-[#2A2A2A] px-3.5 py-2 text-sm text-white hover:border-[#4A4A4A]";
}
