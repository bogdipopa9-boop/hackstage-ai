"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import type { DashboardTab } from "@/lib/client/dashboard-tabs";
import { switchHref, switcherItems, type SwitcherFestival } from "@/lib/client/festival-switcher";
import { PlusIcon } from "./icons";
import { FestivalLogoMark, festivalDates } from "./FestivalBadge";

const ITEM = "flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm text-white outline-none hover:bg-[#1F1F1F] focus-visible:bg-[#1F1F1F]";

/**
 * The current-festival box as a button: opens a menu of all the organizer's festivals (logo, name,
 * dates; the current one checked). Picking one opens its dashboard on the same tab.
 */
export function FestivalSwitcher({
  festivals,
  current,
  tab,
  className,
  children,
}: {
  festivals: readonly SwitcherFestival[];
  current: SwitcherFestival;
  tab: DashboardTab;
  className: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const items = switcherItems(festivals, current);

  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    (menu?.querySelector<HTMLElement>('[aria-current="true"]') ?? menu?.querySelector<HTMLElement>('[role="menuitem"]'))?.focus();
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Arrow keys / Home / End move between the menu items; Tab leaves and closes.
  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Tab") return setOpen(false);
    const all = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = all.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === "ArrowDown" ? (i + 1) % all.length
      : e.key === "ArrowUp" ? (i - 1 + all.length) % all.length
      : e.key === "Home" ? 0
      : e.key === "End" ? all.length - 1
      : -1;
    if (next < 0) return;
    e.preventDefault();
    all[next]?.focus();
  };

  return (
    <div ref={ref} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${current.name}, switch festival`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={className}
      >
        {children}
      </button>
      {open ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Your festivals"
          onKeyDown={onMenuKey}
          className="absolute left-0 right-0 top-full z-30 mt-2 flex max-h-[min(420px,70dvh)] flex-col overflow-y-auto rounded-[14px] border border-[#2A2A2A] bg-[#141414] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.6)]"
        >
          <div className="px-2 pb-1.5 pt-1 text-xs text-[#8A8A8A]">Your festivals</div>
          {items.map((f) => (
            <Link
              key={f.id}
              role="menuitem"
              href={switchHref(f, tab)}
              aria-current={f.current ? "true" : undefined}
              onClick={() => setOpen(false)}
              className={ITEM}
            >
              <FestivalLogoMark theme={null} logoUrl={f.logo} name={f.name} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{f.name}</span>
                <span className="block truncate text-xs text-[#8A8A8A]">
                  {f.is_published ? "Live" : "Draft"} · {festivalDates(f.starts_on, f.ends_on)}
                </span>
              </span>
              {f.current ? (
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12l5 5 9-10" />
                </svg>
              ) : null}
            </Link>
          ))}
          <div className="my-1 border-t border-[#1F1F1F]" />
          <Link role="menuitem" href="/org/festivals/new" onClick={() => setOpen(false)} className={`${ITEM} text-[#BDBDBD]`}>
            <span className="flex w-[30px] justify-center">
              <PlusIcon size={14} />
            </span>
            New festival
          </Link>
          <Link role="menuitem" href="/org" onClick={() => setOpen(false)} className={`${ITEM} text-[#BDBDBD]`}>
            <span className="w-[30px]" />
            All festivals
          </Link>
        </div>
      ) : null}
    </div>
  );
}
