import { redirect } from "next/navigation";
import { Suspense } from "react";
import { loginHref } from "@/lib/auth/routing";

/**
 * Old organizer sign-in address. Since 12 Dec (Razvan's request) there is one way in for everyone: the
 * log-in screen at /login, which sends festival accounts to /org afterwards. The magic-link form is gone;
 * a one-time email link stays only as "Forgot your password? Email me a link" on /login.
 */
export default function OrgLoginPage({ searchParams }: PageProps<"/org/login">) {
  return (
    <Suspense fallback={<main className="min-h-dvh flex-1 bg-black" />}>
      <ToLogin searchParams={searchParams} />
    </Suspense>
  );
}

async function ToLogin({ searchParams }: { searchParams: PageProps<"/org/login">["searchParams"] }): Promise<never> {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : undefined;
  redirect(loginHref("/org", { error }));
}
