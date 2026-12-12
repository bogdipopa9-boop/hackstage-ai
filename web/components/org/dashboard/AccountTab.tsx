"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { api, errorText } from "@/lib/client/api";
import type { Me } from "@/lib/data/me";
import { DISPLAY_NAME_MAX } from "@/lib/limits";
import { AvatarPicker } from "../AvatarPicker";
import { LogOutButton } from "../LogOutButton";
import { RoleChips, type OrgRole } from "../RoleChips";
import { BTN_WHITE, ERROR_TEXT, INPUT } from "../styles";
import { ChevronRight } from "./icons";
import { PublishToggle } from "./PublishToggle";

const GROUP = "overflow-hidden rounded-[18px] border border-[#1F1F1F] bg-[#0C0C0C]";
const LBL = "px-1 pb-2 text-xs font-semibold tracking-[0.08em] text-[#8A8A8A]";

function Row({ children, first = false }: { children: ReactNode; first?: boolean }) {
  return <span className={`flex items-center gap-3 px-4 py-3.5 text-[15px] ${first ? "" : "border-t border-[#1A1A1A]"}`}>{children}</span>;
}

/** Account (OrgDashboard Settings / OrgPhone Settings): photo, name, role, email, festival switches, log out. */
export function AccountTab({
  me,
  email,
  published,
  onMe,
  onPublishChange,
  onOpenListing,
}: {
  me: Me;
  email: string | null;
  published: boolean;
  onMe: (me: Me) => void;
  onPublishChange: (next: boolean) => Promise<void>;
  onOpenListing: () => void;
}) {
  const [name, setName] = useState(me.display_name ?? "");
  const [role, setRole] = useState<OrgRole>((me.role as OrgRole) ?? "organizer");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const dirty = name.trim() !== (me.display_name ?? "") || role !== ((me.role as OrgRole) ?? "organizer");

  const save = async () => {
    if (!name.trim()) return setState("error");
    setState("saving");
    try {
      onMe(await api<Me>("/api/me", { method: "PUT", body: { display_name: name.trim(), role } }));
      setState("saved");
    } catch (err) {
      setErrorMsg(errorText(err, "Couldn't save. Try again."));
      setState("error");
    }
  };

  return (
    <div className="flex max-w-[640px] flex-col gap-6">
      <h1 className="m-0 text-[28px] font-bold md:text-[30px]">Settings</h1>

      <div className="flex flex-col gap-4">
        <AvatarPicker url={me.avatar_url} name={name || me.display_name || "?"} size={64} label="Change photo" onUploaded={onMe} />
        <label className="flex flex-col gap-2 text-[13px] text-[#9A9A9A]">
          Name
          <input
            value={name}
            maxLength={DISPLAY_NAME_MAX}
            onChange={(e) => {
              setName(e.target.value);
              setState("idle");
            }}
            className={INPUT}
          />
        </label>
        <div className="flex flex-col gap-2 text-[13px] text-[#9A9A9A]">
          Role
          <RoleChips
            value={role}
            onChange={(r) => {
              setRole(r);
              setState("idle");
            }}
          />
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={save} disabled={!dirty || state === "saving"} className={BTN_WHITE}>
            {state === "saving" ? "Saving…" : "Save"}
          </button>
          <span aria-live="polite" className={state === "error" ? ERROR_TEXT : "text-[13px] text-[#8A8A8A]"}>
            {state === "saved" ? "Saved" : state === "error" ? (name.trim() ? errorMsg : "Add your name.") : ""}
          </span>
        </div>
      </div>

      <div>
        <div className={LBL}>FESTIVAL</div>
        <div className={GROUP}>
          <Row first>
            <span className="flex-1">
              Published
              <span className="mt-0.5 block text-xs text-[#8A8A8A]">Fans can find you on the home list</span>
            </span>
            <PublishToggle published={published} onChange={onPublishChange} withLabel={false} />
          </Row>
          <button type="button" onClick={onOpenListing} className="block w-full text-left">
            <Row>
              <span className="flex-1">
                Listing
                <span className="mt-0.5 block text-xs text-[#8A8A8A]">Name, dates, city, cover, logo</span>
              </span>
              <ChevronRight />
            </Row>
          </button>
          <Link href="/org" className="block">
            <Row>
              <span className="flex-1">Switch festival</span>
              <ChevronRight />
            </Row>
          </Link>
        </div>
      </div>

      <div>
        <div className={LBL}>TEAM</div>
        <div className={GROUP}>
          <Row first>
            <span className="flex-1">Invite teammate</span>
            <span className="text-[13px] text-[#6A6A6A]">Coming soon</span>
          </Row>
        </div>
      </div>

      <div>
        <div className={LBL}>ACCOUNT</div>
        <div className={GROUP}>
          <Row first>
            <span className="flex-1">Email</span>
            <span className="min-w-0 truncate text-sm text-[#8A8A8A]">{email ?? "—"}</span>
          </Row>
          <LogOutButton className="block w-full border-t border-[#1A1A1A] px-4 py-3.5 text-left text-[15px] text-[#BDBDBD]" />
        </div>
      </div>
    </div>
  );
}
