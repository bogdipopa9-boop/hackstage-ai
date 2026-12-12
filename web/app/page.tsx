import { connection } from "next/server";
import { Suspense } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import { listPublishedFestivals, type FestivalListItem } from "@/lib/data/festivals";
import { LandingList } from "@/components/landing/LandingList";
import { LandingSkeleton } from "@/components/landing/LandingSkeleton";
import { AuthGate } from "@/components/profile/AuthGate";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col bg-black text-white">
      <AuthGate />
      <Suspense fallback={<LandingSkeleton />}>
        <Festivals />
      </Suspense>
    </main>
  );
}

async function Festivals() {
  await connection();
  if (!isSupabaseConfigured()) {
    return <LandingList festivals={[]} notice="Festivals show up here once the database is connected." />;
  }
  let festivals: FestivalListItem[] = [];
  try {
    festivals = await listPublishedFestivals();
  } catch (err) {
    console.error(err);
    return <LandingList festivals={[]} notice="Couldn't load festivals. Try again in a moment." />;
  }
  return <LandingList festivals={festivals} />;
}
