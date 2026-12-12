import { connection } from "next/server";
import { Suspense } from "react";
import { demoFestivalList, isDemoMode } from "@/lib/demo/festivals";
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
  if (isDemoMode()) {
    return (
      <LandingList
        festivals={demoFestivalList()}
        banner="Demo mode: no database connected. Filming, review and trim work for real; sending is simulated."
      />
    );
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
