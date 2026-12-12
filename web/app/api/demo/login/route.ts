import { ApiError, handle, ok, parseBody } from "@/lib/api/http";
import { isDemoMode } from "@/lib/demo/festivals";
import { DEMO_ORG_COOKIE, demoCookieOptions, demoLoginSchema } from "@/lib/demo/org-session";

// Demo-mode organizer sign-in (no Supabase): any valid email signs in on this device. With Supabase
// configured both methods are 404, so the route does not exist in a real deployment.

function assertDemo() {
  if (!isDemoMode()) throw new ApiError(404, "not_found", "Not found");
}

/** `{ email }` -> sets the httpOnly cc_demo_org cookie (7 days) and returns `{ ok: true }`. */
export async function POST(req: Request) {
  return handle(async () => {
    assertDemo();
    const { email } = await parseBody(req, demoLoginSchema);
    const res = ok({ ok: true });
    res.cookies.set(DEMO_ORG_COOKIE, email, demoCookieOptions(req));
    return res;
  });
}

/** Log out: clears the cookie. */
export async function DELETE(req: Request) {
  return handle(async () => {
    assertDemo();
    const res = ok({ ok: true });
    res.cookies.set(DEMO_ORG_COOKIE, "", { ...demoCookieOptions(req), maxAge: 0 });
    return res;
  });
}
