import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { demoFestival, isDemoMode } from "@/lib/demo/festivals";
import { getPublicFestival, type PublicFestival } from "@/lib/data/festivals";
import { isNotEnded } from "@/lib/data/dates";
import { isFanSignedIn } from "@/lib/data/fan-session";
import { FlowPrefetch } from "@/components/app/FlowPrefetch";
import { SignInRedirect } from "@/components/auth/SignInRedirect";
import { AuthGate } from "@/components/profile/AuthGate";
import { CaptureSkeleton } from "@/components/festival/CaptureSkeleton";
import { FestivalProvider } from "@/components/festival/FestivalProvider";
import { NotConfigured } from "@/components/NotConfigured";

type Props = { children: ReactNode; params: Promise<{ slug: string }> };

/**
 * Loads the festival server-side and themes everything under /f/[slug] (spec 06 "Applying the theme").
 * Signed out: the sign-in screen first, then back to this page (a festival QR link works).
 * While it loads: the camera screen's frame (most visits land on the camera: QR codes, the home list),
 * so a tap on a festival slides in a camera screen straight away instead of a black page.
 */
export default function FestivalLayout({ children, params }: Props) {
  return (
    <Suspense fallback={<CaptureSkeleton />}>
      <FestivalShell params={params}>{children}</FestivalShell>
    </Suspense>
  );
}

async function FestivalShell({ children, params }: Props) {
  const { slug } = await params;
  await connection();
  // The session check and the festival lookup are independent round trips: run them together
  // (the page waits for the slower one, not both one after the other). Signed out still wins.
  const lookup = loadFestival(decodeURIComponent(slug));
  if (!(await isFanSignedIn())) return <SignInRedirect />;
  const result = await lookup;
  if (result === "error") {
    return <NotConfigured what="This festival page" reason="Couldn't load the festival. Try again in a moment." />;
  }
  const festival = result;
  if (!festival) notFound();
  return (
    <FestivalProvider initial={festival} ended={!isNotEnded(festival.ends_on)}>
      <AuthGate />
      <FlowPrefetch />
      {children}
    </FestivalProvider>
  );
}

/** The published festival, null if there is none, "error" if it couldn't be read (never rejects). */
async function loadFestival(slug: string): Promise<PublicFestival | null | "error"> {
  if (isDemoMode()) return demoFestival(slug);
  try {
    return await getPublicFestival(slug);
  } catch (err) {
    console.error(err);
    return "error";
  }
}
