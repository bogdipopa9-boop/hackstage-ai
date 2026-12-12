import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { demoFestivalList, isDemoMode } from "@/lib/demo/festivals";
import { listPublishedFestivals, type FestivalListItem } from "@/lib/data/festivals";
import { getFanState, hasSessionCookie } from "@/lib/data/fan-session";
import { safeNext } from "@/lib/client/safe-next";
import { RoleChooser } from "@/components/auth/RoleChooser";
import { SignInScreen } from "@/components/auth/SignInScreen";
import { LandingList } from "@/components/landing/LandingList";
import { LandingSkeleton } from "@/components/landing/LandingSkeleton";
import { AuthGate } from "@/components/profile/AuthGate";

/**
 * `/`: the sign-in screen when signed out (since 12 Dec), the role step when the account never chose,
 * otherwise home (the festival list).
 */
export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="flex flex-1 flex-col bg-black text-white">
      <Suspense fallback={<div className="min-h-dvh flex-1 bg-black" />}>
        <WhileLoading>
          <SignInOrHome searchParams={searchParams} />
        </WhileLoading>
      </Suspense>
    </main>
  );
}

/**
 * The loading state while the session is checked: with a session cookie, home's skeleton (header,
 * search, festival blocks), so going back to `/` shows the list's shape at once instead of a black
 * page; without one (about to see the sign-in screen), plain black as before. Reads cookie names only.
 */
async function WhileLoading({ children }: { children: ReactNode }) {
  const signedIn = await hasSessionCookie();
  return (
    <Suspense fallback={signedIn ? <LandingSkeleton /> : <div className="min-h-dvh flex-1 bg-black" />}>
      {children}
    </Suspense>
  );
}

async function SignInOrHome({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  // `next`: the page a signed-out visitor came from (a festival QR link, /me, ...). Same-site paths only.
  const next = safeNext(typeof sp.next === "string" ? sp.next : null, "/");
  const fan = await getFanState();
  if (fan.state === "signed_out") return <SignInScreen next={next === "/" ? null : next} />;
  // Signed in but never answered (e.g. left during the role step): ask before anything else.
  if (fan.state === "choose") return <RoleChooser heroUrl={null} next={next === "/" ? null : next} />;
  // Already signed in (e.g. another tab): go straight on. Never back to `/` itself (no loops).
  if (new URL(next, "http://x.invalid").pathname !== "/") redirect(next);
  return (
    <>
      <AuthGate />
      <Suspense fallback={<LandingSkeleton />}>
        <Festivals />
      </Suspense>
    </>
  );
}

async function Festivals() {
  if (isDemoMode()) return <LandingList festivals={demoFestivalList()} />;
  let festivals: FestivalListItem[] = [];
  try {
    festivals = await listPublishedFestivals();
  } catch (err) {
    console.error(err);
    return <LandingList festivals={[]} notice="Couldn't load festivals. Try again in a moment." />;
  }
  return <LandingList festivals={festivals} />;
}
