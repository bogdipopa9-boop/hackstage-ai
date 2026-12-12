import { notFound } from "next/navigation";
import { Suspense } from "react";
import { orgGate } from "@/components/org/gate";
import { OrgTopBar } from "@/components/org/OrgTopBar";
import { SetupScreen } from "@/components/org/SetupScreen";
import { getOwnFestival } from "@/lib/data/org";

export default function SetupPage({ params }: PageProps<"/org/festivals/[id]/setup">) {
  return (
    <Suspense fallback={<SetupShell />}>
      <Setup params={params} />
    </Suspense>
  );
}

function SetupShell({ children }: { children?: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-black px-5 pb-12 pt-[max(2rem,var(--top))] text-white sm:px-10">
      <OrgTopBar href="/org" right="Step 2 of 2 · Your festival's look" />
      {children ?? <div className="mx-auto mt-10 h-[600px] w-full max-w-[1100px] animate-pulse rounded-[20px] bg-[#0C0C0C]" />}
    </main>
  );
}

async function Setup({ params }: { params: PageProps<"/org/festivals/[id]/setup">["params"] }) {
  const gate = await orgGate();
  if (!gate.ok) return gate.node;
  const { id } = await params;
  const festival = await getOwnFestival(gate.session.userId, id);
  if (!festival) notFound();
  return (
    <SetupShell>
      <SetupScreen initial={festival} />
    </SetupShell>
  );
}
