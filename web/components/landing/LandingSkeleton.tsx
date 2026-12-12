/** Loading state for `/` while festivals stream in (same header row and first deck card as LandingList). */
export function LandingSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-3.5 px-4 pb-10" aria-busy="true">
      <div className="flex h-10 items-center gap-3.5 px-1 pt-[var(--top)] box-content pb-0.5">
        <div className="text-xl font-bold uppercase tracking-[0.04em]">CROWDCUT</div>
        <span className="h-10 flex-1 rounded-[14px] border border-[#2A2A2A] bg-[#141414]" />
        <span className="h-10 w-10 rounded-full border border-[#2A2A2A] bg-[#141414]" />
        <span className="h-[38px] w-[38px] rounded-full border border-[#2A2A2A] bg-[#141414]" />
      </div>
      <div className="overflow-hidden rounded-[24px] border border-[#1F1F1F] bg-[#111111]">
        <div className="aspect-video bg-[#161616]" />
        <div className="h-[76px]" />
      </div>
    </div>
  );
}
