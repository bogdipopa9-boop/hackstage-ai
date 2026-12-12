"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { signOut } from "@/lib/client/session";

/** Signs the organizer out and goes back to /org/login. */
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
          await signOut();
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
