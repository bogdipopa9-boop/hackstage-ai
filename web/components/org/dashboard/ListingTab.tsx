"use client";

import { useState, type FormEvent } from "react";
import type { OwnFestival } from "@/lib/data/festivals";
import { errorText } from "@/lib/client/api";
import { listingPatch, validateListing, type ListingDraft, type ListingErrors } from "@/lib/client/listing";
import { patchFestival } from "@/lib/client/org-festival";
import { ListingFields } from "../ListingFields";
import { BTN_WHITE, ERROR_TEXT } from "../styles";
import { ArtistsEditor } from "./ArtistsEditor";
import { PublishToggle } from "./PublishToggle";
import { ShareFestival } from "./ShareFestival";

const draftOf = (f: OwnFestival): ListingDraft => ({
  name: f.name,
  website_url: f.website_url,
  city: f.city,
  starts_on: f.starts_on,
  ends_on: f.ends_on,
});

/** Listing tab: edit name, website, city, dates, cover, logo; Published switch; Save changes; Artists (line-up). */
export function ListingTab({
  festival,
  onSaved,
  onPublishChange,
}: {
  festival: OwnFestival;
  onSaved: () => Promise<unknown>;
  onPublishChange: (next: boolean) => Promise<void>;
}) {
  const [draft, setDraft] = useState<ListingDraft>(() => draftOf(festival));
  const [errors, setErrors] = useState<ListingErrors>({});
  const [uploading, setUploading] = useState(0);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const change = (patch: Partial<ListingDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setState("idle");
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateListing(draft);
    setErrors(found);
    if (Object.keys(found).length) return;
    setState("saving");
    try {
      await patchFestival(festival.id, listingPatch(draft, festival.city));
      await onSaved();
      setDraft((d) => ({ ...d, cover_path: undefined, logo_path: undefined }));
      setState("saved");
    } catch (err) {
      setErrorMsg(errorText(err, "Couldn't save. Try again."));
      setState("error");
    }
  };

  return (
    <div className="flex max-w-[640px] flex-col gap-[22px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 text-[28px] font-bold md:text-[30px]">Listing</h1>
          <div className="mt-1 text-sm text-[#8A8A8A]">How you appear on the home list.</div>
        </div>
        <PublishToggle published={festival.is_published} onChange={onPublishChange} />
      </div>
      <form onSubmit={save} noValidate className="flex flex-col gap-[18px]">
        <ListingFields
          draft={draft}
          errors={errors}
          coverUrl={festival.cover_url}
          logoUrl={festival.logo_url}
          onChange={change}
          onUploading={(b) => setUploading((n) => Math.max(0, n + (b ? 1 : -1)))}
        />
        <div className="flex items-center gap-3">
          <button type="submit" disabled={state === "saving" || uploading > 0} className={BTN_WHITE}>
            {state === "saving" ? "Saving…" : uploading > 0 ? "Uploading…" : "Save changes"}
          </button>
          <span aria-live="polite" className={state === "error" ? ERROR_TEXT : "text-[13px] text-[#8A8A8A]"}>
            {state === "saved" ? "Saved" : state === "error" ? errorMsg : ""}
          </span>
        </div>
      </form>
      <ArtistsEditor festival={festival} onSaved={onSaved} />
      <ShareFestival slug={festival.slug} name={festival.name} compact />
    </div>
  );
}
