import { Suspense } from "react";
import { FanGate } from "@/components/auth/FanGate";
import { SettingsScreen } from "@/components/profile/SettingsScreen";

export default function SettingsPage() {
  return (
    <main className="flex flex-1 flex-col bg-black text-white">
      <Suspense fallback={<div className="min-h-dvh flex-1 bg-black" />}>
        <FanGate>
          <SettingsScreen />
        </FanGate>
      </Suspense>
    </main>
  );
}
