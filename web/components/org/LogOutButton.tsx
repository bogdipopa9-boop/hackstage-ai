"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { isDemoMode } from "@/lib/demo/festivals";
import { api } from "@/lib/client/api";
import { fanLogOut } from "@/lib/client/log-out";

/**
 * Signs the organizer out (demo mode: also clears the demo cookie), drops the clips and upload queue
 * kept on this device like the fan log out, and goes back to the sign-in screen at `/` (the one
 * login for fans and festivals).
 */
export function LogOutButton({ className = "", children = "Log out" }: { className?: string; children?: React.ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={className}
      onClick={async () => {
        setBusy(true);
        try {
          if (isDemoMode()) await api("/api/demo/login", { method: "DELETE" }).catch(() => undefined);
          await fanLogOut();
        } finally {
          router.replace("/");
          router.refresh();
        }
      }}
    >
      {children}
    </button>
  );
}
