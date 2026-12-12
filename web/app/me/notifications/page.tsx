import { Suspense } from "react";
import { ScreenSkeleton } from "@/components/app/ScreenSkeleton";
import { FanGate } from "@/components/auth/FanGate";
import { NotificationsScreen } from "@/components/profile/NotificationsScreen";

export default function NotificationsPage() {
  return (
    <main className="flex flex-1 flex-col bg-black text-white">
      <Suspense fallback={<ScreenSkeleton back="/" title="Notifications" />}>
        <FanGate>
          <NotificationsScreen />
        </FanGate>
      </Suspense>
    </main>
  );
}
