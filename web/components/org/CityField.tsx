"use client";

import { useId } from "react";
import { RO_CITIES, findCity } from "@/lib/client/cities";
import { ERROR_TEXT, FIELD, INPUT } from "./styles";

/** City with a built-in list of Romanian festival cities; a listed city fills lat/lng on save. */
export function CityField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const listId = useId();
  const match = findCity(value);
  return (
    <label className={FIELD}>
      City
      <input
        value={value}
        list={listId}
        autoComplete="off"
        placeholder="Costinești"
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          if (match && match.name !== value) onChange(match.name);
        }}
        aria-invalid={!!error}
        className={INPUT}
      />
      <datalist id={listId}>
        {RO_CITIES.map((c) => (
          <option key={c.name} value={c.name} />
        ))}
      </datalist>
      {error ? (
        <span className={ERROR_TEXT}>{error}</span>
      ) : value.trim() && !match ? (
        <span className="text-xs text-[#6A6A6A]">Not on our list, so no map pin for now</span>
      ) : null}
    </label>
  );
}
