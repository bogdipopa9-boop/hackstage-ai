"use client";

/** Required consent checkbox (spec 07), neutral like the main app (the accent stays on the Submit button). */
export function ConsentCheck({ text, checked, onChange }: { text: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm leading-[1.45] text-white/80">
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md border-2 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-white ${
          checked ? "border-white bg-white" : "border-[#5A5A5A] bg-transparent"
        }`}
      >
        {checked ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        ) : null}
      </span>
      <span>{text}</span>
    </label>
  );
}
