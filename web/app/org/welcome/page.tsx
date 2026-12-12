import { redirect } from "next/navigation";
import { Suspense } from "react";
import { orgGate } from "@/components/org/gate";
import { OrgOnboard } from "@/components/org/OrgOnboard";
import { OrgTopBar } from "@/components/org/OrgTopBar";

export default function OrgWelcomePage() {
  return (
    <Suspense fallback={<main className="min-h-dvh flex-1 bg-black" />}>
      <Welcome />
    </Suspense>
  );
}

async function Welcome() {
  const gate = await orgGate({ onboarded: false });
  if (!gate.ok) return gate.node;
  const { me, email } = gate.session;
  if (me.onboarded) redirect("/org");
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-black px-5 pb-8 pt-[max(2rem,var(--top))] text-white">
      <OrgTopBar right={email ? `Signed in as ${email}` : undefined} />
      <div className="mx-auto my-auto w-full max-w-[420px] py-12">
        <OrgOnboard me={me} />
      </div>
    </main>
  );
}
