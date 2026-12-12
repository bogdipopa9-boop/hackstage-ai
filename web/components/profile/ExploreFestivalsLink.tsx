import Link from "next/link";
import { BTN_PRIMARY, BTN_SECONDARY } from "@/components/org/styles";

/** "Explore festivals" -> the festival list at `/` (home when signed in), as the app's squircle button. */
export function ExploreFestivalsLink({ variant = "primary", className = "" }: { variant?: "primary" | "secondary"; className?: string }) {
  const primary = variant === "primary";
  return (
    <Link
      href="/"
      className={`${primary ? BTN_PRIMARY : BTN_SECONDARY} focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white ${className}`}
    >
      Explore festivals
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={primary ? "#000" : "#fff"} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </Link>
  );
}
