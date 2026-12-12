"use client";

import { chip } from "./styles";

export type OrgRole = "organizer" | "marketing" | "content" | "other";

export const ROLES: readonly { value: OrgRole; label: string }[] = [
  { value: "organizer", label: "Organizer" },
  { value: "marketing", label: "Marketing" },
  { value: "content", label: "Content / social" },
  { value: "other", label: "Other" },
];

export function roleLabel(role: string | null | undefined): string {
  return ROLES.find((r) => r.value === role)?.label ?? "Organizer";
}

export function RoleChips({ value, onChange }: { value: OrgRole; onChange: (r: OrgRole) => void }) {
  return (
    <div role="radiogroup" aria-label="Your role" className="flex flex-wrap gap-2">
      {ROLES.map((r) => (
        <button
          key={r.value}
          type="button"
          role="radio"
          aria-checked={value === r.value}
          onClick={() => onChange(r.value)}
          className={chip(value === r.value)}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}
