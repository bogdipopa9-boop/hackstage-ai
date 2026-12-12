"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useMe } from "@/lib/client/me";
import { fetchMine, readSeen, unreadIds } from "@/lib/client/notifications";
import { isDemoMode } from "@/lib/demo/festivals";
import { Avatar } from "@/components/profile/Avatar";
import { NAV_FORWARD } from "@/components/app/PageTransition";
import { SearchBar } from "./SearchBar";

/**
 * Home header: CROWDCUT wordmark, the search bar, the notifications bell and the avatar linking to /me.
 * While the search is open the wordmark folds away and the bar takes its room.
 */
export function LandingHeader({ query, onQueryChange }: { query: string; onQueryChange: (q: string) => void }) {
  const me = useMe((s) => s.me);
  const [searchOpen, setSearchOpen] = useState(false);
  return (
    <header className="flex h-10 items-center px-1">
      <div
        aria-hidden={searchOpen}
        className="overflow-hidden whitespace-nowrap text-xl font-bold uppercase tracking-[0.04em] transition-[max-width,opacity,margin] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ maxWidth: searchOpen ? 0 : 160, opacity: searchOpen ? 0 : 1, marginRight: searchOpen ? 0 : 14 }}
      >
        CROWDCUT
      </div>
      <SearchBar value={query} onChange={onQueryChange} onExpandedChange={setSearchOpen} />
      <div className="ml-2.5 flex shrink-0 items-center gap-2.5">
        <NotificationsBell userId={me?.id ?? null} />
        <Link href="/me" aria-label="Your profile" className="rounded-full border border-[#2A2A2A]">
          <Avatar url={me?.avatar_url} name={me?.display_name} size={38} />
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
      className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2A2A] bg-[#141414]"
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
