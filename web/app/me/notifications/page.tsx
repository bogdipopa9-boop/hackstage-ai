import { Suspense } from "react";
import { FanGate } from "@/components/auth/FanGate";
import { NotificationsScreen } from "@/components/profile/NotificationsScreen";

export default function NotificationsPage() {
  return (
    <main className="flex flex-1 flex-col bg-black text-white">
      <Suspense fallback={<div className="min-h-dvh flex-1 bg-black" />}>
        <FanGate>
          <NotificationsScreen />
        </FanGate>
      </Suspense>
    </main>
  );
}
