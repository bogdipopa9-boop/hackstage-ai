import Link from "next/link";
import { Suspense } from "react";
import { orgGate } from "@/components/org/gate";
import { FestivalListRow } from "@/components/org/FestivalListRow";
import { LogOutButton } from "@/components/org/LogOutButton";
import { OrgTopBar } from "@/components/org/OrgTopBar";
import { BTN_WHITE } from "@/components/org/styles";
import { listOwnFestivals, type OwnFestival } from "@/lib/data/festivals";

export default function MyFestivalsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <MyFestivals />
    </Suspense>
  );
}

const MAIN = "flex min-h-dvh flex-1 flex-col bg-black px-5 pb-8 pt-[max(2rem,var(--top))] text-white sm:px-10";

function ListSkeleton() {
  return (
    <main className={MAIN}>
      <div className="mx-auto mt-24 flex w-full max-w-[760px] flex-col gap-3" aria-busy="true">
        {[0, 1].map((i) => (
          <div key={i} className="h-[90px] animate-pulse rounded-[18px] bg-[#0C0C0C]" />
        ))}
      </div>
    </main>
  );
}

async function MyFestivals() {
  const gate = await orgGate();
  if (!gate.ok) return gate.node;
  const { userId, email } = gate.session;
  let festivals: OwnFestival[] = [];
  let failed = false;
  try {
    festivals = await listOwnFestivals(userId);
  } catch (err) {
    console.error(err);
    failed = true;
  }
  return (
    <main className={MAIN}>
      <OrgTopBar
        href="/org"
        right={
          <span className="flex items-center gap-4">
            <span className="hidden sm:inline">{email}</span>
            <LogOutButton className="text-[#BDBDBD]" />
          </span>
        }
      />
      <div className="mx-auto mt-10 flex w-full max-w-[760px] flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="m-0 text-[30px] font-bold">My festivals</h1>
            <div className="mt-1 text-sm text-[#8A8A8A]">Published festivals show on the home list.</div>
          </div>
          <Link href="/org/festivals/new" className={BTN_WHITE}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
            New festival
          </Link>
        </div>
        {failed ? (
          <p className="m-0 text-[15px] text-[#8A8A8A]">Couldn&rsquo;t load your festivals. Refresh to try again.</p>
        ) : festivals.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-[#2A2A2A] p-9">
            <div className="text-[17px] font-semibold">No festivals yet</div>
            <div className="text-sm text-[#8A8A8A]">List yours and we build its page from your website.</div>
            <Link href="/org/festivals/new" className={`${BTN_WHITE} mt-2`}>
              List your festival
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {festivals.map((f) => (
              <FestivalListRow key={f.id} festival={f} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
