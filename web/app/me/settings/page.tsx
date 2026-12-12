import { Suspense } from "react";
import { ScreenSkeleton } from "@/components/app/ScreenSkeleton";
import { FanGate } from "@/components/auth/FanGate";
import { SettingsScreen } from "@/components/profile/SettingsScreen";

export default function SettingsPage() {
  return (
    <main className="flex flex-1 flex-col bg-black text-white">
      <Suspense fallback={<ScreenSkeleton back="/me" title="Settings" />}>
        <FanGate>
          <SettingsScreen />
        </FanGate>
      </Suspense>
    </main>
  );
}
