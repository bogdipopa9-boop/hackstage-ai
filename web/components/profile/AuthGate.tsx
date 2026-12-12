"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMe } from "@/lib/client/me";

/** First visit: anonymous sign-in (inside useMe.load); not onboarded yet -> /welcome?next=<here>. */
export function AuthGate() {
  const router = useRouter();
  useEffect(() => {
    let alive = true;
    useMe
      .getState()
      .load()
      .then((me) => {
        if (!alive || !me || me.onboarded) return;
        const here = window.location.pathname + window.location.search;
        router.replace(`/welcome?next=${encodeURIComponent(here)}`);
      });
    return () => {
      alive = false;
    };
  }, [router]);
  return null;
}
