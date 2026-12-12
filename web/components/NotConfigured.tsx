/** Shown by server pages when Supabase env vars are missing (build/demo without a backend). */
export function NotConfigured({ what = "This page", reason }: { what?: string; reason?: string }) {
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-2 bg-black px-8 text-center text-white">
      <div className="text-xl font-bold uppercase tracking-[0.04em]">CROWDCUT</div>
      <p className="m-0 text-[15px] text-[#8A8A8A]">{reason ?? `${what} needs a database. Supabase is not configured yet.`}</p>
    </main>
  );
}
