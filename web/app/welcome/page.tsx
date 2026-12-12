import { redirect } from "next/navigation";
import { Suspense } from "react";
import { safeNext } from "@/lib/client/safe-next";

/**
 * Old fan onboarding. Since 12 Dec the name is asked on the sign-in screen at `/`, so this only
 * forwards old links there, keeping a same-site `next`.
 */
export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <main className="flex flex-1 flex-col bg-black">
      <Suspense fallback={<div className="min-h-dvh bg-black" />}>
        <ToSignIn searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ToSignIn({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }): Promise<never> {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null, "/");
  redirect(next === "/" || next.startsWith("/welcome") ? "/" : `/?next=${encodeURIComponent(next)}`);
}
