import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { getOrgSession, type OrgSession } from "@/lib/data/org";
import { loginHref, welcomeHref } from "@/lib/auth/routing";
import { NotConfigured } from "@/components/NotConfigured";
import { FestivalSideNotice } from "./FestivalSideNotice";

export type OrgOk = Extract<OrgSession, { state: "ok" }>;

/**
 * /org/* access (call inside a Suspense boundary): not signed in -> the shared log-in screen (one way in
 * since 12 Dec); an account still at "Who are you?" -> /welcome to finish it; a fan account -> the
 * "festival side" notice; festival account not onboarded -> /org/welcome (unless `onboarded: false`).
 */
export async function orgGate(
  { onboarded = true }: { onboarded?: boolean } = {},
): Promise<{ ok: true; session: OrgOk } | { ok: false; node: ReactNode }> {
  // Always request-time, also when built without Supabase env (no static "not configured" page).
  await connection();
  const s = await getOrgSession();
  if (s.state === "unconfigured") {
    return { ok: false, node: <NotConfigured what="The festival dashboard" /> };
  }
  if (s.state === "signed_out") redirect(loginHref("/org"));
  if (s.state === "attendee") {
    if (!s.onboarded) redirect(welcomeHref("/org"));
    return { ok: false, node: <FestivalSideNotice /> };
  }
  if (onboarded && !s.me.onboarded) redirect("/org/welcome");
  return { ok: true, session: s };
}
