import { ApiError, handle, ok } from "@/lib/api/http";
import { requireUser } from "@/lib/api/auth";
import { canBecomeFestival } from "@/lib/auth/account";
import { becomeFestivalAccount } from "@/lib/data/me";

/**
 * POST /api/me/festival-account (added on 12 Dec 2026 at Razvan's request): the "I run a festival" choice
 * after sign up. No body. Same rule as the 0004 sign-up trigger: a real (non-anonymous) account with an
 * email; the 0006 guard trigger enforces it in the database too. Returns the profile (GET /api/me shape).
 */
export async function POST() {
  return handle(async () => {
    const { userId, user } = await requireUser();
    if (!canBecomeFestival(user)) {
      throw new ApiError(403, "email_required", "Festival accounts need an email sign-up");
    }
    return ok(await becomeFestivalAccount(userId));
  });
}
