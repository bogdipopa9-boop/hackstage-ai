"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, errorText } from "@/lib/client/api";
import { useOrigin } from "@/lib/client/origin";
import { displayLink } from "@/lib/client/qr";
import { copyText } from "@/lib/client/share";
import type { Me } from "@/lib/data/me";
import { DISPLAY_NAME_MAX } from "@/lib/limits";
import { AvatarPicker } from "../AvatarPicker";
import { LogOutButton } from "../LogOutButton";
import { RoleChips, type OrgRole } from "../RoleChips";
import { BTN_WHITE, ERROR_TEXT, INPUT } from "../styles";
import { DeleteFestivalDialog } from "./DeleteFestivalDialog";
import { ChevronRight } from "./icons";
import { PublishToggle } from "./PublishToggle";

const GROUP = "overflow-hidden rounded-[18px] border border-[#1F1F1F] bg-[#0C0C0C]";
const LBL = "px-1 pb-2 text-xs font-semibold tracking-[0.08em] text-[#8A8A8A]";
const SMALL_BTN =
  "inline-flex h-8 items-center justify-center rounded-[10px] border border-[#2A2A2A] bg-[#141414] px-3 text-[13px] font-semibold text-white transition-colors hover:border-[#4A4A4A] disabled:cursor-not-allowed disabled:opacity-40";

function Row({ children, first = false }: { children: ReactNode; first?: boolean }) {
  return <span className={`flex items-center gap-3 px-4 py-3.5 text-[15px] ${first ? "" : "border-t border-[#1A1A1A]"}`}>{children}</span>;
}

/** Festival page link (/f/:slug) with Copy and Open. */
function FestivalLinkRow({ slug }: { slug: string }) {
  const origin = useOrigin();
  const url = origin ? `${origin}/f/${slug}` : "";
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    setNote((await copyText(url)) ? "Copied" : "Couldn't copy");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNote(null), 2000);
  };

  return (
    <Row>
      <span className="min-w-0 flex-1">
        Festival page
        <span className="mt-0.5 block truncate text-xs text-[#8A8A8A]">{url ? displayLink(url) : `…/f/${slug}`}</span>
      </span>
      <span aria-live="polite" className="sr-only">
        {note}
      </span>
      <button type="button" onClick={copy} disabled={!url} className={`${SMALL_BTN} min-w-[64px]`}>
        {note ?? "Copy"}
      </button>
      <a href={`/f/${slug}`} target="_blank" rel="noopener noreferrer" className={SMALL_BTN}>
        Open
      </a>
    </Row>
  );
}

/**
 * Settings (OrgDashboard / OrgPhone, tab id `account`): festival switches and link, your profile,
 * team, account, and Delete festival at the bottom (added 12 Dec).
 */
export function AccountTab({
  me,
  email,
  festival,
  clips,
  videos,
  onMe,
  onPublishChange,
  onOpenListing,
}: {
  me: Me;
  email: string | null;
  festival: { id: string; name: string; slug: string; is_published: boolean };
  clips: number;
  videos: number;
  onMe: (me: Me) => void;
  onPublishChange: (next: boolean) => Promise<void>;
  onOpenListing: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const closeDelete = useCallback(() => setDeleting(false), []);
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
    <div className="flex flex-col gap-6">
      <h1 className="m-0 text-[28px] font-bold md:text-[30px]">Settings</h1>

      <div>
        <div className={LBL}>FESTIVAL</div>
        <div className={GROUP}>
          <Row first>
            <span className="flex-1">
              Published
              <span className="mt-0.5 block text-xs text-[#8A8A8A]">Fans can find you on the home list</span>
            </span>
            <PublishToggle published={festival.is_published} onChange={onPublishChange} withLabel={false} />
          </Row>
          <FestivalLinkRow slug={festival.slug} />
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
        <div className={LBL}>YOUR PROFILE</div>
        <div className={`${GROUP} flex flex-col gap-4 p-4`}>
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

      <div>
        <div className={LBL}>DELETE FESTIVAL</div>
        <div className="flex flex-col gap-4 rounded-[18px] border border-[#FF6F66]/40 bg-[#0C0C0C] p-4">
          <p className="m-0 text-[15px] leading-relaxed text-[#BDBDBD]">
            Deletes {festival.name}, its festival page, every clip fans sent and every video. It can&apos;t be undone.
            <span className="mt-1 block text-[13px] text-[#8A8A8A]">Only want to hide it? Turn off Published instead.</span>
          </p>
          <button
            type="button"
            onClick={() => setDeleting(true)}
            className="inline-flex h-10 items-center justify-center self-start rounded-xl border border-[#FF6F66] bg-transparent px-4 text-sm font-semibold text-[#FF6F66] transition-colors hover:bg-[#FF6F66]/10"
          >
            Delete festival
          </button>
        </div>
      </div>

      {deleting ? (
        <DeleteFestivalDialog
          festivalId={festival.id}
          name={festival.name}
          clips={clips}
          videos={videos}
          onClose={closeDelete}
        />
      ) : null}
    </div>
  );
}
