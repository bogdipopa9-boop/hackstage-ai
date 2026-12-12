import { connection } from "next/server";
import { Suspense } from "react";
import { authHeroUrl } from "@/lib/data/hero";
import { cleanNext } from "@/lib/auth/routing";
import { LoginFlow } from "@/components/profile/LoginFlow";

/**
 * /login (added on 12 Dec 2026 at Razvan's request): the one way in for fans and festivals. Email +
 * password; "Forgot your password? Email me a link"; `step=new-password` after that link;
 * `error=link` when an email link failed in /auth/callback.
 */
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="flex flex-1 flex-col bg-black">
      <Suspense fallback={<div className="min-h-dvh bg-black" />}>
        <Login searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Login({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const next = cleanNext(typeof sp.next === "string" ? sp.next : null);
  const step = sp.step === "new-password" ? "new-password" : null;
  const error = typeof sp.error === "string" ? sp.error : null;
  return <LoginFlow heroUrl={await authHeroUrl()} next={next} step={step} linkError={error} />;
}
