import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import { getPublicFestival } from "@/lib/data/festivals";
import { isNotEnded } from "@/lib/data/dates";
import { AuthGate } from "@/components/profile/AuthGate";
import { FestivalProvider } from "@/components/festival/FestivalProvider";
import { NotConfigured } from "@/components/NotConfigured";

type Props = { children: ReactNode; params: Promise<{ slug: string }> };

/** Loads the festival server-side and themes everything under /f/[slug] (spec 06 "Applying the theme"). */
export default function FestivalLayout({ children, params }: Props) {
  return (
    <Suspense fallback={<div className="min-h-dvh flex-1 bg-black" />}>
      <FestivalShell params={params}>{children}</FestivalShell>
    </Suspense>
  );
}

async function FestivalShell({ children, params }: Props) {
  const { slug } = await params;
  await connection();
  if (!isSupabaseConfigured()) return <NotConfigured what="This festival page" />;
  const festival = await getPublicFestival(decodeURIComponent(slug));
  if (!festival) notFound();
  return (
    <FestivalProvider initial={festival} ended={!isNotEnded(festival.ends_on)}>
      <AuthGate />
      {children}
    </FestivalProvider>
  );
}
