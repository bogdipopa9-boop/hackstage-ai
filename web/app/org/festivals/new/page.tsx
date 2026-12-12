import { Suspense } from "react";
import { orgGate } from "@/components/org/gate";
import { CreateListing } from "@/components/org/CreateListing";
import { OrgTopBar } from "@/components/org/OrgTopBar";

export default function NewFestivalPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh flex-1 bg-black" />}>
      <NewFestival />
    </Suspense>
  );
}

async function NewFestival() {
  const gate = await orgGate();
  if (!gate.ok) return gate.node;
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-black px-5 pb-12 pt-[max(2rem,var(--top))] text-white sm:px-10">
      <OrgTopBar href="/org" right="Step 1 of 2 · Your listing" />
      <CreateListing />
    </main>
  );
}
