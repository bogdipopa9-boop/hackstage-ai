"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Me } from "@/lib/data/me";
import { LogOutButton } from "../LogOutButton";
import { OrgAvatar } from "../OrgAvatar";
import { roleLabel } from "../RoleChips";
import { ChevronDown } from "./icons";

const ITEM = "block w-full rounded-lg px-2.5 py-2 text-left text-sm text-white hover:bg-[#1F1F1F]";

/** Bottom of the sidebar: Account settings / Switch festival / Invite teammate (soon) / Log out. */
export function AccountMenu({ me, email, onSettings }: { me: Me; email: string | null; onSettings: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative -mx-[18px] mt-auto border-t border-[#1F1F1F] px-2.5 pt-3">
      {open ? (
        <div
          role="menu"
          className="absolute bottom-16 left-2.5 right-2.5 z-20 flex flex-col rounded-[14px] border border-[#2A2A2A] bg-[#141414] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.6)]"
        >
          <div className="mb-1 truncate border-b border-[#1F1F1F] px-2.5 pb-2.5 pt-2 text-xs text-[#8A8A8A]">{email}</div>
          <button
            type="button"
            role="menuitem"
            className={ITEM}
            onClick={() => {
              setOpen(false);
              onSettings();
            }}
          >
            Account settings
          </button>
          <Link role="menuitem" href="/org" className={ITEM}>
            Switch festival
          </Link>
          <span role="menuitem" aria-disabled="true" className="flex items-center justify-between rounded-lg px-2.5 py-2 text-sm text-[#6A6A6A]">
            Invite teammate
            <span className="text-xs">Coming soon</span>
          </span>
          <LogOutButton className={`${ITEM} text-[#BDBDBD]`} />
        </div>
      ) : null}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-12 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-white hover:bg-[#111]"
      >
        <OrgAvatar url={me.avatar_url} name={me.display_name} size={30} />
        <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
          {me.display_name ?? "You"} <span className="font-normal text-[#8A8A8A]">· {roleLabel(me.role)}</span>
        </span>
        <ChevronDown />
      </button>
    </div>
  );
}
