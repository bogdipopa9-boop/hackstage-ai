import { ApiError, assertNotDemo, handle, ok, parseBody } from "@/lib/api/http";
import { requireUser } from "@/lib/api/auth";
import { chooseKind } from "@/lib/data/me";
import { chooseKindSchema } from "@/lib/validation/me";

/**
 * `{ kind: 'attendee' | 'festival' }` -> sets profiles.kind and kind_chosen_at (service role; RLS is
 * SELECT-only) and returns the profile. Signed in only; demo mode keeps the choice in the browser.
 */
export async function POST(req: Request) {
  return handle(async () => {
    assertNotDemo();
    const { userId, profile, anonymous } = await requireUser();
    const { kind } = await parseBody(req, chooseKindSchema);
    // Same rule as the 0004 trigger: a festival account needs a real email sign-in.
    if (kind === "festival" && anonymous) throw new ApiError(403, "forbidden", "Sign in with email first");
    return ok(await chooseKind(userId, profile, kind));
  });
}
