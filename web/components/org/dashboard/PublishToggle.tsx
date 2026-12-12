"use client";

import { useState } from "react";
import { errorText } from "@/lib/client/api";
import { Switch } from "./Switch";

/** "Published" switch: PATCH is_published straight away. */
export function PublishToggle({
  published,
  onChange,
  withLabel = true,
}: {
  published: boolean;
  onChange: (next: boolean) => Promise<void>;
  withLabel?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2.5 text-sm font-semibold">
      <Switch
        checked={published}
        disabled={busy}
        label="Published"
        onChange={async (next) => {
          setBusy(true);
          setError(null);
          try {
            await onChange(next);
          } catch (err) {
            setError(errorText(err, "Couldn't save"));
          } finally {
            setBusy(false);
          }
        }}
      />
      {withLabel ? <span>{error ?? (published ? "Published" : "Hidden")}</span> : null}
    </span>
  );
}
