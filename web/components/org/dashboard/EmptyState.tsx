"use client";

import { useState } from "react";
import { errorText } from "@/lib/client/api";
import { BTN_WHITE, ERROR_TEXT, SECTION_LABEL } from "../styles";
import { ShareFestival } from "./ShareFestival";
import { UnlockHint } from "./UnlockHint";

/** Dashboard before any clips (OrgEmpty): QR + festival link, and the first-video hint. */
export function EmptyState({
  slug,
  name,
  published,
  onPublish,
}: {
  slug: string;
  name: string;
  published: boolean;
  onPublish: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="m-0 text-[26px] font-bold leading-[1.15] md:text-[30px]">
          {published ? "You’re live. Now get the crowd filming." : "Almost live. Publish, then get the crowd filming."}
        </h1>
        <div className="mt-1.5 text-sm text-[#8A8A8A]">
          {published
            ? "No clips yet. Put this QR on screens, wristbands and socials."
            : "Your page is ready but hidden from the home list until you publish."}
        </div>
        {!published ? (
          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              disabled={busy}
              className={BTN_WHITE}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await onPublish();
                } catch (err) {
                  setError(errorText(err, "Couldn't publish. Try again."));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Publishing…" : "Publish now"}
            </button>
            {error ? <span className={ERROR_TEXT}>{error}</span> : null}
          </div>
        ) : null}
      </div>
      <ShareFestival slug={slug} name={name} />
      <section className="flex flex-col gap-2.5">
        <div className={SECTION_LABEL}>VIDEOS</div>
        <UnlockHint clips={0} dashed />
      </section>
    </div>
  );
}
