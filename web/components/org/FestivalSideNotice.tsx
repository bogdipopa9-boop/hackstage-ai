import Link from "next/link";
import { BTN_PRIMARY } from "./styles";
import { OrgTopBar } from "./OrgTopBar";

/** Signed in as an attendee on /org/*: explain, link to the festival login (never auto-convert). */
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
        <Link href="/org/login" className={BTN_PRIMARY}>
          Sign in as a festival
        </Link>
        <Link href="/" className="p-2 text-center text-sm text-[#9A9A9A]">
          Back to festivals
        </Link>
      </div>
    </main>
  );
}
