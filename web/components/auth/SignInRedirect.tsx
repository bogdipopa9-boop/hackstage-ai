"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { signInPath } from "@/lib/client/auth";

/** Signed out on a fan page: on to the sign-in screen at `/?next=<this page>` (it returns here after). */
export function SignInRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace(signInPath(window.location.pathname + window.location.search));
  }, [router]);
  return <div className="min-h-dvh flex-1 bg-black" aria-busy="true" />;
}
