/** Over-the-limit message (FanStates). */
export function OverLimitBanner({ text }: { text: string }) {
  return (
    <div role="alert" className="rounded-2xl border border-[#6D2722] bg-[#261512] px-3.5 py-3 text-sm leading-[1.4] text-[#F8B1AA]">
      {text}
    </div>
  );
}
