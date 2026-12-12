"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, errorText } from "@/lib/client/api";
import type { Me } from "@/lib/data/me";
import { DISPLAY_NAME_MAX } from "@/lib/limits";
import { AvatarPicker } from "./AvatarPicker";
import { RoleChips, type OrgRole } from "./RoleChips";
import { BTN_PRIMARY, ERROR_TEXT, FIELD, INPUT } from "./styles";

/** /org/welcome (OrgOnboard): photo or initial, name, role -> create listing. */
export function OrgOnboard({ me: initial }: { me: Me }) {
  const router = useRouter();
  const [me, setMe] = useState(initial);
  const [name, setName] = useState(initial.display_name ?? "");
  const [role, setRole] = useState<OrgRole>((initial.role as OrgRole) ?? "organizer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const display_name = name.trim();
    if (!display_name) {
      setError("Add your name so your team knows who's who.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api<Me>("/api/me", { method: "PUT", body: { display_name, role, onboarded: true } });
      router.replace("/org/festivals/new");
    } catch (err) {
      setBusy(false);
      setError(errorText(err, "Couldn't save. Try again."));
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-[22px]">
      <div>
        <h1 className="m-0 text-[32px] font-bold leading-[1.1] sm:text-[36px]">Welcome. Who&rsquo;s running the show?</h1>
        <p className="mb-0 mt-2.5 text-[15px] text-[#9A9A9A]">Your teammates see this when you invite them.</p>
      </div>
      <AvatarPicker
        url={me.avatar_url}
        name={name || "?"}
        note="Or keep your initial"
        onUploaded={(next) => setMe(next)}
      />
      <label className={FIELD}>
        Your name
        <input
          value={name}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="name"
          onChange={(e) => setName(e.target.value)}
          className={INPUT}
        />
      </label>
      <div className={FIELD}>
        Your role
        <RoleChips value={role} onChange={setRole} />
      </div>
      {error ? (
        <p role="alert" className={`m-0 ${ERROR_TEXT}`}>
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={busy} className={`${BTN_PRIMARY} mt-1.5`}>
        {busy ? "Saving…" : "Continue to your festival"}
      </button>
    </form>
  );
}
