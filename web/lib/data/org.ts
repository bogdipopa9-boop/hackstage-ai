import { cache } from "react";
import { isUuid } from "@/lib/api/paths";
import { isDemoMode } from "@/lib/demo/festivals";
import { DEMO_ORG_USER_ID, demoOrgMe, readDemoEmail } from "@/lib/demo/org-session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { publicUrl } from "@/lib/storage";
import type { Festival, Media } from "@/lib/types/db";
import { EMPTY_STATS, summarizeMedia, type MediaStats } from "@/lib/client/media-filter";
import { listOwnFestivals, type OwnFestival } from "./festivals";
import { getMe, type Me } from "./me";
import { todayISO } from "./dates";

export type OrgSession =
  | { state: "signed_out" }
  | { state: "attendee" }
  | { state: "ok"; userId: string; email: string | null; me: Me };

/**
 * Who is looking at /org/* (read once per request; layouts and pages share it). Demo mode (no
 * Supabase): the cc_demo_org cookie from POST /api/demo/login is the session.
 */
export const getOrgSession = cache(async (): Promise<OrgSession> => {
  if (isDemoMode()) {
    const email = await readDemoEmail();
    if (!email) return { state: "signed_out" };
    return { state: "ok", userId: DEMO_ORG_USER_ID, email, me: demoOrgMe(email) };
  }
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { state: "signed_out" };
  let me: Me;
  try {
    me = await getMe(data.user.id);
  } catch {
    return { state: "signed_out" };
  }
  if (me.kind !== "festival") return { state: "attendee" };
  return { state: "ok", userId: data.user.id, email: data.user.email ?? null, me };
});

/** The caller's festival (published or not), or null if missing / not theirs. */
export async function getOwnFestival(userId: string, festivalId: string): Promise<OwnFestival | null> {
  if (isDemoMode()) return (await listOwnFestivals(userId)).find((f) => f.id === festivalId) ?? null;
  if (!isUuid(festivalId)) return null;
  const { data, error } = await createAdminClient()
    .from("festivals")
    .select("*")
    .eq("id", festivalId)
    .eq("owner_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const f = data as Festival;
  return {
    ...f,
    cover_url: f.cover_path ? publicUrl("covers", f.cover_path) : null,
    logo_url: f.logo_path ? publicUrl("covers", f.logo_path) : null,
  };
}

/** Media inbox header counts (spec 05: total clips, contributors, new today, chip counts). Caller verified ownership. */
export async function getMediaStats(festivalId: string): Promise<MediaStats> {
  if (isDemoMode()) return EMPTY_STATS;
  const { data, error } = await createAdminClient()
    .from("media")
    .select("type, status, contributor_id, created_at")
    .eq("festival_id", festivalId)
    .neq("status", "pending_upload");
  if (error) throw error;
  return summarizeMedia((data ?? []) as Pick<Media, "type" | "status" | "contributor_id" | "created_at">[], todayISO());
}
