/** Loading state for `/` while festivals stream in. */
export function LandingSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-3.5 px-4 pb-10" aria-busy="true">
      <div className="flex flex-col gap-4 pb-1.5 pt-[var(--top)]">
        <div className="flex items-center justify-between px-2">
          <div className="text-xl font-bold uppercase tracking-[0.04em]">CROWDCUT</div>
          <span className="h-[34px] w-[34px] rounded-full border border-[#2A2A2A] bg-[#141414]" />
        </div>
        <div className="h-[54px] rounded-2xl border border-[#2A2A2A] bg-[#141414]" />
      </div>
      <div className="h-[360px] rounded-[20px] border border-[#1F1F1F] bg-[#111111]" />
      <div className="h-[180px] rounded-[18px] border border-[#1F1F1F] bg-[#111111]" />
      <div className="h-[180px] rounded-[18px] border border-[#1F1F1F] bg-[#111111]" />
    </div>
  );
}
