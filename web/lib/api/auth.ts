import { ApiError } from "@/lib/api/http";
import { isDemoMode } from "@/lib/demo/festivals";
import { demoOrgProfile, DEMO_ORG_USER_ID, readDemoEmail } from "@/lib/demo/org-session";
import { listOwnFestivals } from "@/lib/data/festivals";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Festival, Profile } from "@/lib/types/db";

/** Signed-in user + profile (401 otherwise). `anonymous`: a leftover anonymous session (none since 12 Dec). */
export async function requireUser(): Promise<{ userId: string; profile: Profile; anonymous: boolean }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new ApiError(401, "unauthorized", "Sign in required");
  const { data: profile } = await createAdminClient()
    .from("profiles")
    .select("*")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile) throw new ApiError(401, "unauthorized", "Profile not found");
  return { userId: data.user.id, profile: profile as Profile, anonymous: data.user.is_anonymous === true };
}

export async function requireFestivalAccount(): Promise<{ userId: string; profile: Profile }> {
  if (isDemoMode()) {
    // Demo mode: the cc_demo_org cookie is the organizer session (lib/demo/org-session.ts).
    const email = await readDemoEmail();
    if (!email) throw new ApiError(401, "unauthorized", "Sign in required");
    return { userId: DEMO_ORG_USER_ID, profile: demoOrgProfile(email) };
  }
  const ctx = await requireUser();
  if (ctx.profile.kind !== "festival") {
    throw new ApiError(403, "forbidden", "Festival account required");
  }
  return ctx;
}

/** Returns the festival row if the caller owns it (404 if missing, 403 if not owner). */
export async function requireOwner(festivalId: string): Promise<Festival> {
  const { userId } = await requireFestivalAccount();
  if (isDemoMode()) {
    const own = (await listOwnFestivals(userId)).find((f) => f.id === festivalId);
    if (!own) throw new ApiError(404, "not_found", "Festival not found");
    return own;
  }
  const { data } = await createAdminClient()
    .from("festivals")
    .select("*")
    .eq("id", festivalId)
    .maybeSingle();
  if (!data) throw new ApiError(404, "not_found", "Festival not found");
  if (data.owner_id !== userId) throw new ApiError(403, "forbidden", "Not your festival");
  return data as Festival;
}
