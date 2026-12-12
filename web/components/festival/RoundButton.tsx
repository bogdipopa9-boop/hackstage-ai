import Link from "next/link";
import type { ReactNode } from "react";

/** v2 glass circle (Bogdan's BPCamera style): dark translucent fill, blur, thin light border. No size. */
export const GLASS =
  "flex items-center justify-center rounded-full border border-white/15 bg-[rgba(9,18,23,0.6)] backdrop-blur-xl";

const CLS = `h-11 w-11 ${GLASS}`;

/** 44 px round glass button (v2 back / discard); pass a size class to change it. */
export function RoundButton({
  href,
  onClick,
  label,
  children,
  className = "",
}: {
  href?: string;
  onClick?: () => void;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  if (href) {
    return (
      <Link href={href} aria-label={label} className={`${CLS} ${className}`}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" aria-label={label} onClick={onClick} className={`${CLS} ${className}`}>
      {children}
    </button>
  );
}

export function BackIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
