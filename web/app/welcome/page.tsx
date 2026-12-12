import { connection } from "next/server";
import { Suspense } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import { listPublishedFestivals } from "@/lib/data/festivals";
import { WelcomeFlow } from "@/components/profile/WelcomeFlow";

export default function WelcomePage() {
  return (
    <main className="flex flex-1 flex-col bg-black">
      <Suspense fallback={<div className="min-h-dvh bg-black" />}>
        <Welcome />
      </Suspense>
    </main>
  );
}

/** Hero: a crowd photo. There is no stock image in the repo, so use the first published festival cover. */
async function Welcome() {
  await connection();
  let heroUrl: string | null = null;
  if (isSupabaseConfigured()) {
    try {
      heroUrl = (await listPublishedFestivals()).find((f) => f.cover_url)?.cover_url ?? null;
    } catch {
      heroUrl = null;
    }
  }
  return <WelcomeFlow heroUrl={heroUrl} />;
}
