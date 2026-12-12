import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { getOrgSession, type OrgSession } from "@/lib/data/org";
import { FestivalSideNotice } from "./FestivalSideNotice";

export type OrgOk = Extract<OrgSession, { state: "ok" }>;

/**
 * /org/* access (call inside a Suspense boundary): not signed in -> the sign-in screen at `/` (a
 * festival account lands back on /org from there); attendee -> the
 * "festival side" notice. No onboarding step: organizers give their name at sign-up.
 */
export async function orgGate(): Promise<{ ok: true; session: OrgOk } | { ok: false; node: ReactNode }> {
  // Always request-time: the session comes from request cookies (Supabase, or the demo cookie).
  await connection();
  const s = await getOrgSession();
  if (s.state === "signed_out") redirect("/");
  if (s.state === "attendee") return { ok: false, node: <FestivalSideNotice /> };
  return { ok: true, session: s };
}
