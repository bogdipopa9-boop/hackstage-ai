import { cache } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import { isUuid } from "@/lib/api/paths";
import { isAccount } from "@/lib/auth/account";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { publicUrl } from "@/lib/storage";
import type { Festival, Media } from "@/lib/types/db";
import { summarizeMedia, type MediaStats } from "@/lib/client/media-filter";
import type { OwnFestival } from "./festivals";
import { getMe, type Me } from "./me";
import { todayISO } from "./dates";

export type OrgSession =
  | { state: "unconfigured" }
  | { state: "signed_out" }
  | { state: "attendee"; onboarded: boolean }
  | { state: "ok"; userId: string; email: string | null; me: Me };

/** Who is looking at /org/* (read once per request; layouts and pages share it). */
export const getOrgSession = cache(async (): Promise<OrgSession> => {
  if (!isSupabaseConfigured()) return { state: "unconfigured" };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  // An old anonymous session is not an account (12 Dec, Razvan's request): log in first.
  if (!data.user || !isAccount(data.user)) return { state: "signed_out" };
  let me: Me;
  try {
    me = await getMe(data.user.id);
  } catch {
    return { state: "signed_out" };
  }
  if (me.kind !== "festival") return { state: "attendee", onboarded: me.onboarded };
  return { state: "ok", userId: data.user.id, email: data.user.email ?? null, me };
});

/** The caller's festival (published or not), or null if missing / not theirs. */
export async function getOwnFestival(userId: string, festivalId: string): Promise<OwnFestival | null> {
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
  const { data, error } = await createAdminClient()
    .from("media")
    .select("type, status, contributor_id, created_at")
    .eq("festival_id", festivalId)
    .neq("status", "pending_upload");
  if (error) throw error;
  return summarizeMedia((data ?? []) as Pick<Media, "type" | "status" | "contributor_id" | "created_at">[], todayISO());
}
