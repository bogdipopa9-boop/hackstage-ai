"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Neutral error screen for /org/* (e.g. the database is unreachable). */
export default function OrgError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-4 bg-black px-8 text-center text-white">
      <div className="text-xl font-bold uppercase tracking-[0.04em]">CROWDCUT</div>
      <p className="m-0 text-[15px] text-[#8A8A8A]">Something went wrong loading this page.</p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="h-10 rounded-xl bg-white px-4 text-sm font-semibold text-black"
        >
          Try again
        </button>
        <Link href="/org" className="flex h-10 items-center rounded-xl border border-[#2A2A2A] bg-[#141414] px-4 text-sm font-semibold">
          My festivals
        </Link>
      </div>
    </main>
  );
}
