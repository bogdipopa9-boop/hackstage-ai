import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { getOrgSession, type OrgSession } from "@/lib/data/org";
import { NotConfigured } from "@/components/NotConfigured";
import { FestivalSideNotice } from "./FestivalSideNotice";

export type OrgOk = Extract<OrgSession, { state: "ok" }>;

/**
 * /org/* access (call inside a Suspense boundary): not signed in -> /org/login; attendee -> the
 * "festival side" notice; not onboarded -> /org/welcome (unless `onboarded: false`).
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
  if (s.state === "signed_out") redirect("/org/login");
  if (s.state === "attendee") return { ok: false, node: <FestivalSideNotice /> };
  if (onboarded && !s.me.onboarded) redirect("/org/welcome");
  return { ok: true, session: s };
}
