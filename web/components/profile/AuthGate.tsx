"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { NAV_NONE } from "@/components/app/PageTransition";
import { useMe } from "@/lib/client/me";
import { gateTarget } from "@/lib/auth/routing";

/**
 * Fan pages need an account (changed 12 Dec 2026 at Razvan's request; before, visitors were signed in
 * anonymously). Reads the session without creating one: signed out -> sign up (`signedOut="signup"`, the
 * landing and festival pages) or log in (`"login"`, pages only an account has: /me, settings,
 * notifications); signed in but the welcome steps unfinished -> /welcome. Checks again when the browser
 * restores the page from its back/forward cache (e.g. Back after logging out).
 */
export function AuthGate({ signedOut = "signup" }: { signedOut?: "signup" | "login" }) {
  const router = useRouter();
  useEffect(() => {
    let alive = true;
    const check = (force: boolean) =>
      useMe
        .getState()
        .load(force)
        .then((me) => {
          if (!alive) return;
          const here = window.location.pathname + window.location.search;
          const to = gateTarget({ status: useMe.getState().status, me }, here, signedOut);
          if (to) router.replace(to, { transitionTypes: [NAV_NONE] });
        });
    void check(false);
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) void check(true);
    };
    window.addEventListener("pageshow", onShow);
    return () => {
      alive = false;
      window.removeEventListener("pageshow", onShow);
    };
  }, [router, signedOut]);
  return null;
}
