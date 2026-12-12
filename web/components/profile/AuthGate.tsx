"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { signInPath } from "@/lib/client/auth";
import { useMe } from "@/lib/client/me";
import { signOut } from "@/lib/client/session";

/**
 * Loads the profile for the page (header avatar, credits). If the session is gone (signed out in
 * another tab, expired), goes to the sign-in screen at `/?next=<here>`. Nothing signs in from here.
 */
export function AuthGate() {
  const router = useRouter();
  useEffect(() => {
    let alive = true;
    void useMe
      .getState()
      .load()
      .then(async () => {
        if (!alive || useMe.getState().status !== "signed_out") return;
        // Drop whatever is left of the session (e.g. the API refused it) so the server agrees.
        await signOut().catch(() => undefined);
        router.replace(signInPath(window.location.pathname + window.location.search));
        router.refresh();
      });
    return () => {
      alive = false;
    };
  }, [router]);
  return null;
}
