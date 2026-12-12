"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { isDemoMode } from "@/lib/demo/festivals";
import { api } from "@/lib/client/api";
import { signOut } from "@/lib/client/session";

/** Signs the organizer out (demo mode: clears the demo cookie) and goes back to /org/login. */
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
          if (isDemoMode()) await api("/api/demo/login", { method: "DELETE" });
          else await signOut();
        } finally {
          router.replace("/org/login");
          router.refresh();
        }
      }}
    >
      {children}
    </button>
  );
}
