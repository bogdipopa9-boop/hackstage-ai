"use client";

import Link from "next/link";
import { useMe } from "@/lib/client/me";
import { Avatar } from "@/components/profile/Avatar";

/** CROWDCUT wordmark, the user's city and the avatar linking to /me. */
export function LandingHeader({ city }: { city: string | null }) {
  const me = useMe((s) => s.me);
  return (
    <header className="flex items-center justify-between px-2">
      <div className="text-xl font-bold uppercase tracking-[0.04em]">CROWDCUT</div>
      <div className="flex items-center gap-3">
        {city ? (
          <div className="flex items-center gap-1.5 text-[13px] text-[#8A8A8A]">
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
              <circle cx="12" cy="9.5" r="2.5" />
            </svg>
            {city}
          </div>
        ) : null}
        <Link href="/me" aria-label="Your profile" className="rounded-full border border-[#2A2A2A]">
          <Avatar url={me?.avatar_url} name={me?.display_name} size={34} />
        </Link>
      </div>
    </header>
  );
}
