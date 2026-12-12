import Link from "next/link";
import { BTN_PRIMARY } from "./styles";
import { LogOutButton } from "./LogOutButton";
import { OrgTopBar } from "./OrgTopBar";

/**
 * Signed in as an attendee on /org/*: explain, and offer to log out to the sign-in screen at `/` to
 * use a festival account (never auto-convert).
 */
export function FestivalSideNotice() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-black px-5 pb-8 pt-[max(2rem,var(--top))] text-white">
      <OrgTopBar right="For festivals" />
      <div className="mx-auto my-auto flex w-full max-w-[400px] flex-col gap-5 py-16">
        <h1 className="m-0 text-[36px] font-bold leading-[1.05]">This is the festival side</h1>
        <p className="m-0 text-base leading-[1.45] text-[#9A9A9A]">
          You&rsquo;re using CROWDCUT as a fan on this device. Festival teams sign in with their work email to
          manage a listing and make videos.
        </p>
        <LogOutButton className={`${BTN_PRIMARY} w-full`}>Sign in as a festival</LogOutButton>
        <Link href="/" className="p-2 text-center text-sm text-[#9A9A9A]">
          Back to festivals
        </Link>
      </div>
    </main>
  );
}
