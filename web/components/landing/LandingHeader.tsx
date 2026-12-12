"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useMe } from "@/lib/client/me";
import { fetchMine, readSeen, unreadIds } from "@/lib/client/notifications";
import { isDemoMode } from "@/lib/demo/festivals";
import { Avatar } from "@/components/profile/Avatar";
import { NAV_FORWARD } from "@/components/app/PageTransition";

/** CROWDCUT wordmark, the user's city, the notifications bell and the avatar linking to /me. */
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
        <NotificationsBell userId={me?.id ?? null} />
        <Link href="/me" aria-label="Your profile" className="rounded-full border border-[#2A2A2A]">
          <Avatar url={me?.avatar_url} name={me?.display_name} size={34} />
        </Link>
      </div>
    </header>
  );
}

/**
 * Bell next to the avatar (home page only), opening /me/notifications. The dot shows credited videos
 * the fan hasn't opened the list since. Only for a profile already loaded in this tab (never signs
 * anyone in from here), never in demo mode, and only after the page is idle so `/` never waits on it.
 */
function NotificationsBell({ userId }: { userId: string | null }) {
  const [unread, setUnread] = useState<{ userId: string; count: number } | null>(null);
  const count = userId && unread?.userId === userId ? unread.count : 0;

  useEffect(() => {
    if (!userId || isDemoMode()) return;
    let alive = true;
    const run = () => {
      fetchMine(userId, 60_000)
        .then((mine) => {
          if (!alive) return;
          const ids = mine.credited_videos.map((v) => v.id);
          setUnread({ userId, count: unreadIds(ids, readSeen(userId)).length });
        })
        .catch(() => undefined);
    };
    if ("requestIdleCallback" in window) {
      const handle = window.requestIdleCallback(run, { timeout: 2000 });
      return () => {
        alive = false;
        window.cancelIdleCallback(handle);
      };
    }
    const timer = setTimeout(run, 500);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [userId]);

  return (
    <Link
      href="/me/notifications"
      transitionTypes={[NAV_FORWARD]}
      aria-label={count > 0 ? `Notifications, ${count} new` : "Notifications"}
      className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#2A2A2A] bg-[#141414]"
    >
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {count > 0 ? (
        <span aria-hidden="true" className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full border-2 border-black bg-[#FF6F66]" />
      ) : null}
    </Link>
  );
}
