import { connection } from "next/server";
import type { ReactNode } from "react";
import { isFanSignedIn } from "@/lib/data/fan-session";
import { SignInRedirect } from "./SignInRedirect";

/**
 * Fan pages that need a session (/me, /me/settings, /me/notifications): signed out -> the sign-in
 * screen with `next` set to this page. Request-time: render inside a Suspense boundary.
 */
export async function FanGate({ children }: { children: ReactNode }) {
  await connection();
  if (!(await isFanSignedIn())) return <SignInRedirect />;
  return children;
}
