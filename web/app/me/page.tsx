import { Suspense } from "react";
import { FanGate } from "@/components/auth/FanGate";
import { ProfileScreen } from "@/components/profile/ProfileScreen";

export default function MePage() {
  return (
    <main className="flex flex-1 flex-col bg-black text-white">
      <Suspense fallback={<div className="min-h-dvh flex-1 bg-black" />}>
        <FanGate>
          <ProfileScreen />
        </FanGate>
      </Suspense>
    </main>
  );
}
