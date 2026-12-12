"use client";

import { useState } from "react";
import { logOut } from "@/lib/client/auth";
import { loginHref } from "@/lib/auth/routing";

/** Logs out (session + everything this browser kept for the account) and opens the log-in screen. */
export function LogOutButton({
  className = "",
  children = "Log out",
  dest = loginHref("/org"),
}: {
  className?: string;
  children?: React.ReactNode;
  dest?: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={className}
      onClick={() => {
        setBusy(true);
        void logOut(dest);
      }}
    >
      {children}
    </button>
  );
}
