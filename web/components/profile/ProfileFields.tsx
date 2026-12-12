"use client";

import { useState } from "react";
import { z } from "zod";
import { DISPLAY_NAME_MAX } from "@/lib/limits";
import { useMe } from "@/lib/client/me";

const emailSchema = z.string().trim().email();

/** Editable name + notification email; each saves on blur. */
export function ProfileFields() {
  const me = useMe((s) => s.me);
  const [name, setName] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const saveName = async () => {
    if (name === null) return;
    const v = name.trim();
    if (!v || v === me?.display_name) return setName(null);
    try {
      await useMe.getState().save({ display_name: v });
      setName(null);
      setMsg("Saved");
    } catch {
      setMsg("Couldn't save your name");
    }
  };

  const saveEmail = async () => {
    if (email === null) return;
    const v = email.trim();
    if (v === (me?.notify_email ?? "")) return setEmail(null);
    const parsed = emailSchema.safeParse(v);
    if (v && !parsed.success) return setMsg("Check the email address");
    try {
      await useMe.getState().save({ notify_email: v ? parsed.data : null });
      setEmail(null);
      setMsg("Saved");
    } catch {
      setMsg("Couldn't save the email");
    }
  };

  const row = "flex flex-col items-stretch gap-1.5 px-4 py-3.5";
  return (
    <div>
      <div className="overflow-hidden rounded-[18px] border border-[#1F1F1F] bg-[#0C0C0C]">
        <label className={row}>
          <span className="text-xs text-[#8A8A8A]">Name in the credits</span>
          <input
            value={name ?? me?.display_name ?? ""}
            maxLength={DISPLAY_NAME_MAX}
            placeholder="Your name"
            onChange={(e) => {
              setName(e.currentTarget.value);
              setMsg(null);
            }}
            onBlur={saveName}
            className="border-0 bg-transparent p-0 text-base text-white outline-none placeholder:text-[#5A5A5A]"
          />
        </label>
        <label className={`${row} border-t border-[#1F1F1F]`}>
          <span className="text-xs text-[#8A8A8A]">Email for &ldquo;your video is out&rdquo;</span>
          <input
            type="email"
            inputMode="email"
            value={email ?? me?.notify_email ?? ""}
            placeholder="you@email.com"
            onChange={(e) => {
              setEmail(e.currentTarget.value);
              setMsg(null);
            }}
            onBlur={saveEmail}
            className="border-0 bg-transparent p-0 text-base text-white outline-none placeholder:text-[#5A5A5A]"
          />
        </label>
      </div>
      {msg ? <div className="mt-2 px-1 text-xs text-[#8A8A8A]">{msg}</div> : null}
    </div>
  );
}
