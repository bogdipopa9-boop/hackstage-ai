import { connection } from "next/server";
import { Suspense } from "react";
import { authHeroUrl } from "@/lib/data/hero";
import { cleanNext } from "@/lib/auth/routing";
import { WelcomeFlow } from "@/components/profile/WelcomeFlow";

/** /welcome: sign up (name, email, password), then "Who are you?", then the fan photo step. */
export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <main className="flex flex-1 flex-col bg-black">
      <Suspense fallback={<div className="min-h-dvh bg-black" />}>
        <Welcome searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Welcome({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const next = cleanNext(typeof sp.next === "string" ? sp.next : null);
  const step = sp.step === "password" ? "password" : null;
  return <WelcomeFlow heroUrl={await authHeroUrl()} next={next} step={step} />;
}
