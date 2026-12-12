import Link from "next/link";

/**
 * Loading state for the /me screens (the Suspense fallback while the session is checked, also what a
 * prefetch holds before the tap): the screen's top bar, with a working back button and the title, in
 * the same place as ScreenHeader. The screen slides in with its header at once instead of a black page.
 */
export function ScreenSkeleton({ back, title }: { back: string; title: string }) {
  return (
    <div
      className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-[22px] px-4 pb-10 pt-[var(--top)]"
      aria-busy="true"
    >
      <div className="flex items-center justify-between">
        <Link
          href={back}
          aria-label="Back"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#2A2A2A] bg-[#141414]"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
        <span className="text-base font-semibold">{title}</span>
        <span className="w-10" />
      </div>
    </div>
  );
}
