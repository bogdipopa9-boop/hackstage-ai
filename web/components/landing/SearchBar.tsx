"use client";

import { useRef, useState } from "react";

/**
 * Header search (home): a short bar between the CROWDCUT wordmark and the bell. Tapping it expands it
 * over the wordmark (LandingHeader hides the wordmark while `expanded`); it folds back when it loses
 * focus with nothing typed. Escape clears and folds.
 */
export function SearchBar({
  value,
  onChange,
  onExpandedChange,
}: {
  value: string;
  onChange: (v: string) => void;
  onExpandedChange: (expanded: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const expanded = focused || value.length > 0;

  const setFocus = (f: boolean, v = value) => {
    setFocused(f);
    onExpandedChange(f || v.length > 0);
  };

  return (
    <label
      className="flex h-10 min-w-0 flex-1 cursor-text items-center gap-2.5 rounded-[14px] border bg-[#141414] pl-3 pr-1.5 transition-[border-color,background-color] duration-300"
      style={{ borderColor: expanded ? "#4A4A4A" : "#2A2A2A", backgroundColor: expanded ? "#1A1A1A" : "#141414" }}
    >
      <svg aria-hidden="true" className="shrink-0" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={expanded ? "#FFFFFF" : "#9A9A9A"} strokeWidth="2" strokeLinecap="round">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-4-4" />
      </svg>
      <input
        ref={input}
        type="search"
        enterKeyHint="search"
        aria-label="Search festivals"
        placeholder={expanded ? "Search festivals, cities" : "Search"}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            onChange("");
            setFocus(false, "");
            input.current?.blur();
          }
        }}
        className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[15px] text-white outline-none placeholder:text-[#7A7A7A] [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2A2A2A]"
        >
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      ) : null}
    </label>
  );
}
