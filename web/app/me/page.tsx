import { Suspense } from "react";
import { ScreenSkeleton } from "@/components/app/ScreenSkeleton";
import { FanGate } from "@/components/auth/FanGate";
import { ProfileScreen } from "@/components/profile/ProfileScreen";

export default function MePage() {
  return (
    <main className="flex flex-1 flex-col bg-black text-white">
      <Suspense fallback={<ScreenSkeleton back="/" title="Profile" />}>
        <FanGate>
          <ProfileScreen />
        </FanGate>
      </Suspense>
    </main>
  );
}
