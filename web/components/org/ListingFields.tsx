"use client";

import type { LogoSlotHint } from "@/lib/client/brand-preview";
import type { ListingDraft, ListingErrors } from "@/lib/client/listing";
import { CityField } from "./CityField";
import { ImageSlot } from "./ImageSlot";
import { ERROR_TEXT, FIELD, INPUT } from "./styles";

/** Listing fields shared by Create listing and the dashboard Listing tab (spec 05). */
export function ListingFields({
  draft,
  errors,
  coverUrl,
  logoUrl,
  onChange,
  onUploading,
  onCoverPreview,
  onLogoPreview,
  onWebsiteBlur,
  logoHint,
  onUseFoundLogo,
}: {
  draft: ListingDraft;
  errors: ListingErrors;
  coverUrl: string | null;
  logoUrl: string | null;
  onChange: (patch: Partial<ListingDraft>) => void;
  onUploading?: (busy: boolean) => void;
  /** Local preview of a newly picked cover (for the home-list preview). */
  onCoverPreview?: (url: string) => void;
  /** Local preview of a newly picked logo (for the camera page preview). */
  onLogoPreview?: (url: string) => void;
  /** The website field lost focus (Create listing reads the site at once). */
  onWebsiteBlur?: () => void;
  /** Create listing: the logo found on the website (or a hint while it is read) for the empty Logo slot. */
  logoHint?: LogoSlotHint | null;
  /** Create listing: drop the uploaded logo and use the found one again. */
  onUseFoundLogo?: () => void;
}) {
  const err = (k: keyof ListingErrors) =>
    errors[k] ? <span className={ERROR_TEXT}>{errors[k]}</span> : null;
  return (
    <>
      <label className={FIELD}>
        Festival name
        <input
          value={draft.name}
          maxLength={120}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="Beach, Please!"
          aria-invalid={!!errors.name}
          className={INPUT}
        />
        {err("name")}
      </label>
      <label className={FIELD}>
        Website
        <input
          value={draft.website_url}
          inputMode="url"
          autoComplete="url"
          onChange={(e) => onChange({ website_url: e.target.value })}
          onBlur={onWebsiteBlur}
          placeholder="https://beach-please.ro"
          aria-invalid={!!errors.website_url}
          className={INPUT}
        />
        {err("website_url")}
      </label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <CityField value={draft.city} onChange={(city) => onChange({ city })} error={errors.city} />
        <label className={FIELD}>
          Starts
          <input
            type="date"
            value={draft.starts_on}
            onChange={(e) => onChange({ starts_on: e.target.value })}
            aria-invalid={!!errors.starts_on}
            className={INPUT}
          />
          {err("starts_on")}
        </label>
        <label className={FIELD}>
          Ends
          <input
            type="date"
            value={draft.ends_on}
            min={draft.starts_on || undefined}
            onChange={(e) => onChange({ ends_on: e.target.value })}
            aria-invalid={!!errors.ends_on}
            className={INPUT}
          />
          {err("ends_on")}
        </label>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr]">
        <ImageSlot
          kind="cover"
          label="Cover photo"
          currentUrl={coverUrl}
          onUploaded={(cover_path, url) => {
            onChange({ cover_path });
            onCoverPreview?.(url);
          }}
          onBusy={onUploading}
        />
        <ImageSlot
          kind="logo"
          label="Logo"
          currentUrl={logoUrl}
          onUploaded={(logo_path, url) => {
            onChange({ logo_path });
            onLogoPreview?.(url);
          }}
          onBusy={onUploading}
          hint={logoHint}
          onUseFound={onUseFoundLogo}
        />
      </div>
    </>
  );
}
