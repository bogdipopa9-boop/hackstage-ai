import Link from "next/link";
import type { ReactNode } from "react";

/** CROWDCUT wordmark + a short note on the right (login, onboarding, create, setup). */
export function OrgTopBar({ right, href = "/" }: { right?: ReactNode; href?: string }) {
  return (
    <div className="mx-auto flex w-full max-w-[1100px] items-center justify-between gap-4">
      <Link href={href} className="text-lg font-bold uppercase tracking-[0.04em]">
        CROWDCUT
      </Link>
      {right ? <div className="min-w-0 truncate text-right text-[13px] text-[#8A8A8A]">{right}</div> : null}
    </div>
  );
}
