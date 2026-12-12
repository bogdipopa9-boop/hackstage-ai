"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { NAV_BACK, NAV_FORWARD } from "@/components/app/PageTransition";
import { useMe } from "@/lib/client/me";
import { buildNotifications, EMPTY_MINE, fetchMine, markSeen, type NotificationItem } from "@/lib/client/notifications";
import { SQUARE_BTN } from "./ScreenHeader";

const CARD = "rounded-2xl border border-[#1F1F1F] bg-[#0C0C0C]";

/** /me/notifications: "your video is out" items (newest first). */
export function NotificationsScreen() {
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    void useMe
      .getState()
      .load()
      .then((me) => (me ? fetchMine(me.id).then((mine) => ({ me, mine })) : null))
      .catch(() => null)
      .then((res) => {
        if (!alive) return;
        const list = buildNotifications(res?.mine ?? EMPTY_MINE);
        // Opening the list marks everything in it as seen (clears the dot on the home bell);
        // the ones that were new keep a "New" tag for this visit.
        setFresh(res ? markSeen(res.me.id, list.map((n) => n.id)) : []);
        setItems(list);
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-[22px] px-4 pb-10 pt-[var(--top)]">
      <div className="flex items-center justify-between">
        <Link href="/" aria-label="Back" transitionTypes={[NAV_BACK]} className={SQUARE_BTN}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
        <h1 className="text-base font-semibold">Notifications</h1>
        <span className="w-10" />
      </div>

      <section className="flex flex-col gap-2.5" aria-busy={items === null}>
        {items === null ? (
          <>
            <div className={`h-[86px] ${CARD}`} />
            <div className={`h-[86px] ${CARD} opacity-60`} />
          </>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#2A2A2A] p-4 text-sm leading-snug text-[#8A8A8A]">
            Nothing yet. When a festival&apos;s video uses your clip, you&apos;ll see it here.
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {items.map((n) => (
              <li key={n.id}>
                <Link href={n.href} transitionTypes={[NAV_FORWARD]} className={`flex items-center gap-3 p-2.5 ${CARD}`}>
                  <span className="h-16 w-12 shrink-0 overflow-hidden rounded-[10px] bg-[#141414]">
                    {n.thumbnailUrl ? <img src={n.thumbnailUrl} alt="" className="h-full w-full object-cover" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[15px] font-semibold">
                        {n.festivalName} · {n.kindLabel}
                      </span>
                      {fresh.includes(n.id) ? (
                        <span className="shrink-0 rounded-full bg-white px-1.5 py-px text-[10px] font-bold uppercase tracking-[0.04em] text-black">
                          New
                        </span>
                      ) : null}
                    </span>
                    <span className="block text-[13px] text-[#8A8A8A]">{n.line}</span>
                  </span>
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A8A8A" strokeWidth="2.2" strokeLinecap="round">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="px-1 text-xs leading-snug text-[#8A8A8A]">We&apos;ll email your account address when your video is out.</p>
    </div>
  );
}
