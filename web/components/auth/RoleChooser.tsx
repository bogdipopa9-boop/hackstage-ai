"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { errorText } from "@/lib/client/api";
import { useMe } from "@/lib/client/me";
import { chooseRole, destinationFor, type Kind } from "@/lib/client/role";
import { Spinner } from "../Spinner";
import { AuthHero } from "./AuthHero";

const OPTIONS: { kind: Kind; title: string; line: string }[] = [
  { kind: "attendee", title: "I'm going to a festival", line: "Send your clips and end up in the aftermovie." },
  { kind: "festival", title: "I run a festival", line: "Collect your crowd's clips and make the videos." },
];

function Arrow({ color }: { color: string }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/**
 * "How are you using CrowdCut?" (V2SignUp look), asked once after sign-in or sign-up: tap a card to
 * save the answer and go on, to `next` if there is one, else home (attendee) or /org (festival). `highlight`: the card to stress.
 * `overlay`: covers the page.
 */
export function RoleChooser({
  heroUrl,
  next,
  highlight,
  overlay = false,
}: {
  heroUrl: string | null;
  next: string | null;
  highlight?: Kind;
  overlay?: boolean;
}) {
  const router = useRouter();
  // The tapped card, and one async transition for the save (POST /api/me/role, or the demo login)
  // plus the navigation after it, so the spinner lasts until the next page has rendered.
  const [picked, setPicked] = useState<Kind | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const busy = pending ? picked : null;

  const choose = (kind: Kind) => {
    if (busy) return;
    setPicked(kind);
    setError(null);
    startTransition(async () => {
      try {
        await chooseRole(kind);
      } catch (err) {
        setError(errorText(err, "Couldn't save your choice. Check your connection and try again."));
        return;
      }
      useMe.getState().reset();
      startTransition(() => {
        router.replace(destinationFor(kind, next));
        router.refresh();
      });
    });
  };

  const screen = (
    <div className="relative mx-auto min-h-dvh w-full max-w-[480px] overflow-hidden bg-black text-white">
      <AuthHero url={heroUrl} />
      <div className="absolute left-6 top-[calc(var(--top)+16px)] z-10 text-xl font-bold uppercase tracking-[0.04em]">CROWDCUT</div>
      <div className="relative flex min-h-dvh flex-col justify-end gap-3.5 px-5 pb-[max(34px,calc(var(--safe-bottom)+16px))] pt-[300px]">
        <h1 className="m-0 mb-2 text-[34px] font-bold leading-[1.05]">How are you using CrowdCut?</h1>
        {OPTIONS.map((o) => {
          const on = highlight === o.kind || busy === o.kind;
          return (
            <button
              key={o.kind}
              type="button"
              disabled={!!busy}
              aria-busy={busy === o.kind || undefined}
              onClick={() => choose(o.kind)}
              className={`flex min-h-[92px] items-center gap-4 rounded-[20px] border px-5 py-4 text-left transition-[color,background-color,border-color,opacity] ${
                on ? "border-white bg-white text-black" : "border-[#2A2A2A] bg-[#141414] text-white enabled:hover:border-[#5A5A5A]"
              } ${busy && busy !== o.kind ? "opacity-50" : ""}`}
            >
              <span className="flex flex-1 flex-col gap-1">
                <span className="text-[18px] font-bold leading-tight">{o.title}</span>
                <span className={`text-sm ${on ? "text-[#3A3A3A]" : "text-[#8A8A8A]"}`}>{o.line}</span>
              </span>
              {busy === o.kind ? <Spinner size={20} tone="dark" /> : <Arrow color={on ? "#000" : "#fff"} />}
            </button>
          );
        })}
        {error ? (
          <p role="alert" className="m-0 text-center text-sm text-[#FF6F66]">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );

  return overlay ? <div className="fixed inset-0 z-50 overflow-y-auto bg-black">{screen}</div> : screen;
}
