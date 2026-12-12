"use client";

import { useMemo, useState, type FormEvent } from "react";
import { artistCount, parseArtists, type Artist } from "@/lib/artists";
import type { OwnFestival } from "@/lib/data/festivals";
import { addArtistName, artistsPatch, findArtistsOnSite, isDirty, removeArtist, withFound } from "@/lib/client/artists-editor";
import { errorText } from "@/lib/client/api";
import { patchFestival } from "@/lib/client/org-festival";
import { BTN, BTN_WHITE, CARD, ERROR_TEXT, INPUT } from "../styles";
import { CloseIcon } from "./icons";

type FindState = { kind: "idle" } | { kind: "busy" } | { kind: "found"; n: number } | { kind: "none" } | { kind: "error"; message: string };

/**
 * Listing tab → Artists (added 12 Dec): the line-up fans pick from on the artist picker. Removable
 * chips with thumbnails, add a name, "Find artists on the website" (Firecrawl + Claude, merged into
 * the list and saved), and Save (PATCH, the server builds the ids).
 */
export function ArtistsEditor({ festival, onSaved }: { festival: OwnFestival; onSaved: () => Promise<unknown> }) {
  const saved = useMemo(() => parseArtists(festival.artists), [festival.artists]);
  const [draft, setDraft] = useState<Artist[]>(saved);
  const [name, setName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [find, setFind] = useState<FindState>({ kind: "idle" });
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState("");
  const dirty = isDirty(draft, saved);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const r = addArtistName(draft, name);
    if (r.error !== undefined) {
      setAddError(r.error);
      return;
    }
    setDraft(r.list);
    setName("");
    setAddError(null);
    setSave("idle");
  };

  const remove = (a: Artist) => {
    setDraft((d) => removeArtist(d, a.id));
    setSave("idle");
  };

  const findOnSite = async () => {
    setFind({ kind: "busy" });
    try {
      const res = await findArtistsOnSite(festival.id);
      if (res.found > 0) {
        setDraft((d) => withFound(d, res.artists));
        setFind({ kind: "found", n: res.found });
        await onSaved().catch(() => null);
      } else {
        setFind({ kind: "none" });
      }
    } catch (err) {
      setFind({ kind: "error", message: errorText(err, "Couldn't reach the site. Try again.") });
    }
  };

  const saveList = async () => {
    setSave("saving");
    try {
      await patchFestival(festival.id, artistsPatch(draft));
      await onSaved();
      setSave("saved");
    } catch (err) {
      setSaveError(errorText(err, "Couldn't save. Try again."));
      setSave("error");
    }
  };

  const busy = find.kind === "busy";

  return (
    <section aria-labelledby="artists-heading" className={`${CARD} flex flex-col gap-4 p-5 md:p-6`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="artists-heading" className="m-0 text-[20px] font-bold">
            Artists
          </h2>
          <div className="mt-1 text-sm text-[#8A8A8A]">Fans pick who they filmed, so every artist can get their own reels.</div>
        </div>
        <span className="text-sm font-semibold tabular-nums text-[#8A8A8A]">{artistCount(draft.length)}</span>
      </div>

      {draft.length ? (
        <ul aria-label="Artists" className="m-0 flex max-h-[340px] list-none flex-wrap gap-2 overflow-y-auto p-0">
          {draft.map((a) => (
            <li
              key={a.id}
              className="inline-flex max-w-full items-center gap-2 rounded-[10px] border border-[#2A2A2A] bg-[#141414] py-1 pl-1 pr-1 text-sm"
            >
              {a.image_url ? (
                <img
                  src={a.image_url}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 shrink-0 rounded-[7px] bg-[#1F1F1F] object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[#1F1F1F] text-xs font-semibold text-[#B0B0B0]"
                >
                  {a.name.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="min-w-0 max-w-[220px] truncate">{a.name}</span>
              <button
                type="button"
                aria-label={`Remove ${a.name}`}
                onClick={() => remove(a)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#8A8A8A] hover:bg-[#1F1F1F] hover:text-white"
              >
                <CloseIcon />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-sm text-[#8A8A8A]">
          No line-up yet. Find it on your website or add names yourself. Without artists, fans skip this step.
        </div>
      )}

      <form onSubmit={add} noValidate className="flex flex-col gap-1.5">
        <div className="flex gap-2">
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (addError) setAddError(null);
            }}
            placeholder="Add an artist"
            aria-label="Artist name"
            aria-invalid={addError ? true : undefined}
            aria-describedby={addError ? "artist-add-error" : undefined}
            maxLength={120}
            className={INPUT}
          />
          <button type="submit" className={`${BTN} h-12 shrink-0`}>
            Add
          </button>
        </div>
        {addError ? (
          <div id="artist-add-error" className={ERROR_TEXT}>
            {addError}
          </div>
        ) : null}
      </form>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={findOnSite} disabled={busy} className={BTN}>
          {busy ? "Reading your site…" : "Find artists on the website"}
        </button>
        <span aria-live="polite" className={find.kind === "error" ? ERROR_TEXT : "text-[13px] text-[#8A8A8A]"}>
          {find.kind === "busy"
            ? "This can take up to a minute."
            : find.kind === "found"
              ? `Found ${find.n} on the site.`
              : find.kind === "none"
                ? "Couldn't find a lineup on the site"
                : find.kind === "error"
                  ? find.message
                  : ""}
        </span>
      </div>

      <div className="flex items-center gap-3 border-t border-[#1F1F1F] pt-4">
        <button type="button" onClick={saveList} disabled={save === "saving" || busy || !dirty} className={BTN_WHITE}>
          {save === "saving" ? "Saving…" : "Save artists"}
        </button>
        <span aria-live="polite" className={save === "error" ? ERROR_TEXT : "text-[13px] text-[#8A8A8A]"}>
          {save === "saved" && !dirty
            ? "Saved"
            : save === "error"
              ? saveError
              : dirty
                ? "Unsaved changes"
                : ""}
        </span>
      </div>
    </section>
  );
}
