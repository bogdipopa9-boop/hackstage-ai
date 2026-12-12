import Link from "next/link";
import { welcomeHref } from "@/lib/auth/routing";
import { BTN_PRIMARY } from "./styles";
import { LogOutButton } from "./LogOutButton";
import { OrgTopBar } from "./OrgTopBar";

/** Signed in with a fan account on /org/*: explain, offer to log out and sign up as a festival (never auto-convert). */
export function FestivalSideNotice() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-black px-5 pb-8 pt-[max(2rem,var(--top))] text-white">
      <OrgTopBar right="For festivals" />
      <div className="mx-auto my-auto flex w-full max-w-[400px] flex-col gap-5 py-16">
        <h1 className="m-0 text-[36px] font-bold leading-[1.05]">This is the festival side</h1>
        <p className="m-0 text-base leading-[1.45] text-[#9A9A9A]">
          You&rsquo;re logged in with a fan account. Festival dashboards belong to festival accounts: log out,
          then sign up with your festival&rsquo;s email and pick &ldquo;I run a festival&rdquo;.
        </p>
        <LogOutButton className={BTN_PRIMARY} dest={welcomeHref("/org")}>
          Log out and sign up
        </LogOutButton>
        <Link href="/" className="p-2 text-center text-sm text-[#9A9A9A]">
          Back to festivals
        </Link>
      </div>
    </main>
  );
}
