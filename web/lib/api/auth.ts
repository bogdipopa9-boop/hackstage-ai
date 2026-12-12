import { ApiError } from "@/lib/api/http";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Festival, Profile } from "@/lib/types/db";

export async function requireUser(): Promise<{ userId: string; profile: Profile }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new ApiError(401, "unauthorized", "Sign in required");
  const { data: profile } = await createAdminClient()
    .from("profiles")
    .select("*")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile) throw new ApiError(401, "unauthorized", "Profile not found");
  return { userId: data.user.id, profile: profile as Profile };
}

export async function requireFestivalAccount() {
  const ctx = await requireUser();
  if (ctx.profile.kind !== "festival") {
    throw new ApiError(403, "forbidden", "Festival account required");
  }
  return ctx;
}

/** Returns the festival row if the caller owns it (404 if missing, 403 if not owner). */
export async function requireOwner(festivalId: string): Promise<Festival> {
  const { userId } = await requireFestivalAccount();
  const { data } = await createAdminClient()
    .from("festivals")
    .select("*")
    .eq("id", festivalId)
    .maybeSingle();
  if (!data) throw new ApiError(404, "not_found", "Festival not found");
  if (data.owner_id !== userId) throw new ApiError(403, "forbidden", "Not your festival");
  return data as Festival;
}
