"use client";

/** Sticky chat-bar search (spec 05 "Landing blocks"): 54 px, radius 16, #141414, border #2A2A2A. */
export function SearchBar({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label
      className="flex h-[54px] items-center gap-3 rounded-2xl border bg-[#141414] px-[18px]"
      style={{ borderColor: value ? "#4A4A4A" : "#2A2A2A" }}
    >
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9A9A9A" strokeWidth="2" strokeLinecap="round">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-4-4" />
      </svg>
      <input
        type="search"
        aria-label="Search festivals"
        placeholder="Search festivals, cities"
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        className="h-[52px] min-w-0 flex-1 border-0 bg-transparent p-0 text-base text-white outline-none placeholder:text-[#7A7A7A]"
      />
    </label>
  );
}
