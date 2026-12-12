import { notFound } from "next/navigation";
import { Suspense } from "react";
import { orgGate } from "@/components/org/gate";
import { Dashboard } from "@/components/org/dashboard/Dashboard";
import { parseTab } from "@/lib/client/dashboard-tabs";
import { EMPTY_STATS, type MediaStats } from "@/lib/client/media-filter";
import { getMediaStats, getOwnFestival } from "@/lib/data/org";

type Props = PageProps<"/org/festivals/[id]">;

export default function FestivalDashboardPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <FestivalDashboard params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function DashboardSkeleton() {
  return (
    <main className="flex min-h-dvh flex-1 bg-black" aria-busy="true">
      <div className="hidden w-[250px] shrink-0 border-r border-[#1F1F1F] md:block" />
      <div className="flex flex-1 flex-col gap-6 px-4 pt-[var(--top)] md:px-9 md:pt-7">
        <div className="h-9 w-48 animate-pulse rounded-xl bg-[#111]" />
        <div className="h-[300px] animate-pulse rounded-[20px] bg-[#0C0C0C]" />
      </div>
    </main>
  );
}

async function FestivalDashboard({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const gate = await orgGate();
  if (!gate.ok) return gate.node;
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const festival = await getOwnFestival(gate.session.userId, id);
  if (!festival) notFound();
  let stats: MediaStats = EMPTY_STATS;
  try {
    stats = await getMediaStats(festival.id);
  } catch (err) {
    console.error("media stats failed", err);
  }
  return (
    <Dashboard
      initialFestival={festival}
      me={gate.session.me}
      email={gate.session.email}
      stats={stats}
      initialTab={parseTab(sp.tab)}
    />
  );
}
