"use client";

import { useState } from "react";
import { z } from "zod";
import { useMe } from "@/lib/client/me";

const emailSchema = z.string().trim().email();

/** "Ping me when it drops": saves notify_email via PUT /api/me (no email is sent in the MVP). */
export function NotifyEmail() {
  const saved = useMe((s) => s.me?.notify_email ?? "");
  const [draft, setDraft] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");
  const value = draft ?? saved;
  const isSaved = draft === null && !!saved && state === "idle";

  const save = async () => {
    const parsed = emailSchema.safeParse(value);
    if (!parsed.success) {
      setState("error");
      return;
    }
    setState("saving");
    try {
      await useMe.getState().save({ notify_email: parsed.data });
      setDraft(null);
      setState("idle");
    } catch {
      setState("error");
    }
  };

  return (
    <div className="flex flex-col gap-2 text-[13px] font-extrabold uppercase tracking-[0.02em] text-white/60">
      <label htmlFor="notify-email">Ping me when it drops</label>
      <span className="flex h-[52px] items-center rounded-fest-pill border border-white/10 bg-white/5 pl-[18px] pr-1.5">
        <input
          id="notify-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="your@email.com"
          value={value}
          onChange={(e) => {
            setDraft(e.currentTarget.value);
            setState("idle");
          }}
          onKeyDown={(e) => e.key === "Enter" && void save()}
          className="min-w-0 flex-1 border-0 bg-transparent text-base font-semibold normal-case tracking-normal text-white outline-none placeholder:text-white/40"
        />
        <button
          type="button"
          onClick={save}
          disabled={state === "saving" || isSaved}
          className="flex h-10 items-center rounded-fest-pill px-3.5 text-xs"
          style={
            isSaved
              ? { background: "#292B29", color: "#fff" }
              : { background: "var(--c-primary)", color: "var(--c-on-primary)" }
          }
        >
          {state === "saving" ? "SAVING" : isSaved ? "SAVED" : "SAVE"}
        </button>
      </span>
      {state === "error" ? (
        <span className="text-xs font-semibold normal-case tracking-normal text-[#FF6F66]">Check the email address.</span>
      ) : null}
    </div>
  );
}
