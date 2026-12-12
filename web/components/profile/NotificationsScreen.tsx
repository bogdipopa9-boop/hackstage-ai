"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { NAV_BACK, NAV_FORWARD } from "@/components/app/PageTransition";
import { useMe } from "@/lib/client/me";
import { buildNotifications, EMPTY_MINE, fetchMine, markSeen, type NotificationItem } from "@/lib/client/notifications";
import { updateMeSchema } from "@/lib/validation/me";
import { AuthGate } from "./AuthGate";
import { SQUARE_BTN } from "./ScreenHeader";

const LABEL = "px-1 text-xs font-semibold tracking-[0.08em] text-[#8A8A8A]";
const CARD = "rounded-2xl border border-[#1F1F1F] bg-[#0C0C0C]";

/** /me/notifications: "your video is out" items (newest first) and the email preference for them. */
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
      {/* Needs an account (12 Dec): signed out -> /login?next=/me/notifications. */}
      <AuthGate signedOut="login" />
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

      <EmailPreference />
    </div>
  );
}

/** "Email me when my video is out": the saved notify_email with Change, or a field to add one. */
function EmailPreference() {
  const saved = useMe((s) => s.me?.notify_email ?? "");
  // Profile still loading: a placeholder instead of an empty field that flips to the saved email.
  const loading = useMe((s) => s.me === null && (s.status === "idle" || s.status === "loading"));
  const [draft, setDraft] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "error" | "failed">("idle");
  const editing = draft !== null || !saved;
  const value = draft ?? "";

  const save = async () => {
    const v = value.trim();
    if (!v && !saved) return setState("error");
    // Empty with a saved email = stop using it (same as clearing it on the profile).
    const parsed = updateMeSchema.shape.notify_email.safeParse(v || null);
    if (!parsed.success) return setState("error");
    setState("saving");
    try {
      await useMe.getState().save({ notify_email: parsed.data ?? null });
      setDraft(null);
      setState("idle");
    } catch {
      setState("failed");
    }
  };

  return (
    <section className="flex flex-col gap-2.5">
      <div className={LABEL}>EMAIL ME WHEN MY VIDEO IS OUT</div>
      <div className={`flex flex-col gap-3 p-4 ${CARD}`}>
        {loading ? (
          <div className="h-11 rounded-xl bg-[#141414]" />
        ) : editing ? (
          <div className="flex items-center gap-2">
            <label htmlFor="notify-email" className="sr-only">
              Email
            </label>
            <input
              id="notify-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@email.com"
              value={value}
              onChange={(e) => {
                setDraft(e.currentTarget.value);
                setState("idle");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") void save();
              }}
              className="h-11 min-w-0 flex-1 rounded-xl border border-[#2A2A2A] bg-[#141414] px-3.5 text-base text-white outline-none placeholder:text-[#5A5A5A] focus-visible:border-[#5A5A5A]"
            />
            <button
              type="button"
              disabled={state === "saving"}
              onClick={() => void save()}
              className="h-11 shrink-0 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-50"
            >
              {state === "saving" ? "Saving" : "Save"}
            </button>
            {saved ? (
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setState("idle");
                }}
                className="h-11 shrink-0 px-1.5 text-sm text-[#BDBDBD]"
              >
                Cancel
              </button>
            ) : null}
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="min-w-0 flex-1 truncate text-[15px]">{saved}</span>
            <button type="button" onClick={() => setDraft(saved)} className="shrink-0 text-sm font-semibold text-[#BDBDBD]">
              Change
            </button>
          </div>
        )}
        {state === "error" ? <span className="text-xs text-[#FF6F66]">Check the email address.</span> : null}
        {state === "failed" ? <span className="text-xs text-[#FF6F66]">Couldn&apos;t save the email. Try again.</span> : null}
        <p className="text-xs leading-snug text-[#8A8A8A]">
          {loading || (saved && !editing)
            ? "We'll use this email to tell you when your video is out."
            : "Add an email and we'll use it to tell you when your video is out."}
          {saved && editing ? " Leave it empty to stop." : ""}
        </p>
      </div>
    </section>
  );
}
