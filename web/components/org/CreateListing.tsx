"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { logoSlotHint } from "@/lib/client/brand-preview";
import { EMPTY_LISTING, listingBody, validateListing, type ListingDraft, type ListingErrors } from "@/lib/client/listing";
import type { Festival } from "@/lib/types/db";
import { useBrandPreview, WebsitePreview } from "./BrandPreview";
import { ListingFields } from "./ListingFields";
import { ListingPreview } from "./ListingPreview";
import { BTN_PRIMARY, ERROR_TEXT } from "./styles";

/**
 * /org/festivals/new (OrgCreate): the listing form with a live "FROM YOUR WEBSITE" preview (logo +
 * brand colour read from the typed website), POST /api/festivals, then the setup screen.
 */
export function CreateListing() {
  const router = useRouter();
  const [draft, setDraft] = useState<ListingDraft>(EMPTY_LISTING);
  const [errors, setErrors] = useState<ListingErrors>({});
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const brand = useBrandPreview(draft.website_url);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = (patch: Partial<ListingDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch)) delete next[k as keyof ListingErrors];
      return next;
    });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateListing(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setError(null);
    try {
      const festival = await api<Festival>("/api/festivals", { method: "POST", body: listingBody(draft) });
      router.push(`/org/festivals/${festival.id}/setup`);
    } catch (err) {
      setBusy(false);
      setError(
        err instanceof ApiClientError && err.status === 400
          ? "Check the fields and try again."
          : errorText(err, "Couldn't create the listing. Try again."),
      );
    }
  };

  return (
    <div className="mx-auto mt-10 flex w-full max-w-[1100px] flex-wrap gap-14">
      <form onSubmit={submit} noValidate className="flex min-w-0 flex-[1_1_440px] flex-col gap-5">
        <div>
          <h1 className="m-0 text-[32px] font-bold sm:text-[36px]">List your festival</h1>
          <p className="mb-0 mt-2 text-[15px] text-[#9A9A9A]">
            Attendees find you on the home list. Your website link lets us take your logo and brand colour.
          </p>
        </div>
        <ListingFields
          draft={draft}
          errors={errors}
          coverUrl={null}
          logoUrl={null}
          onChange={change}
          onCoverPreview={setCoverPreview}
          onLogoPreview={setLogoPreview}
          onWebsiteBlur={brand.check}
          logoHint={logoSlotHint(brand.state)}
          onUseFoundLogo={() => {
            // No logo_path: the server keeps the logo it finds on the site (theme.logoUrl).
            change({ logo_path: undefined });
            setLogoPreview(null);
          }}
          onUploading={(b) => setUploading((n) => Math.max(0, n + (b ? 1 : -1)))}
        />
        {error ? (
          <p role="alert" className={`m-0 ${ERROR_TEXT}`}>
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={busy || uploading > 0} className={`${BTN_PRIMARY} mt-2`}>
          {busy ? "Creating…" : uploading > 0 ? "Uploading…" : "Create my festival page"}
        </button>
      </form>
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-10 md:max-w-[360px]">
        <WebsitePreview state={brand.state} name={draft.name} uploadedLogo={logoPreview} />
        <ListingPreview
          name={draft.name}
          city={draft.city}
          startsOn={draft.starts_on}
          endsOn={draft.ends_on}
          coverUrl={coverPreview}
        />
      </div>
    </div>
  );
}
