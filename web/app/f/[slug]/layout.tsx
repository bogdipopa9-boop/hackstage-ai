import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { demoFestival, isDemoMode } from "@/lib/demo/festivals";
import { getPublicFestival, type PublicFestival } from "@/lib/data/festivals";
import { isNotEnded } from "@/lib/data/dates";
import { isFanSignedIn } from "@/lib/data/fan-session";
import { SignInRedirect } from "@/components/auth/SignInRedirect";
import { AuthGate } from "@/components/profile/AuthGate";
import { FestivalProvider } from "@/components/festival/FestivalProvider";
import { NotConfigured } from "@/components/NotConfigured";

type Props = { children: ReactNode; params: Promise<{ slug: string }> };

/**
 * Loads the festival server-side and themes everything under /f/[slug] (spec 06 "Applying the theme").
 * Signed out: the sign-in screen first, then back to this page (a festival QR link works).
 */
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
  if (!(await isFanSignedIn())) return <SignInRedirect />;
  let festival: PublicFestival | null;
  if (isDemoMode()) {
    festival = demoFestival(decodeURIComponent(slug));
  } else {
    try {
      festival = await getPublicFestival(decodeURIComponent(slug));
    } catch (err) {
      console.error(err);
      return <NotConfigured what="This festival page" reason="Couldn't load the festival. Try again in a moment." />;
    }
  }
  if (!festival) notFound();
  return (
    <FestivalProvider initial={festival} ended={!isNotEnded(festival.ends_on)}>
      <AuthGate />
      {children}
    </FestivalProvider>
  );
}
