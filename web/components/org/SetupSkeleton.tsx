/**
 * Grey phone screen while the logo and colour are fetched (OrgThemeGen): the cover fades in (blurred) once the
 * photo is "found", the rest stays skeleton until the theme is ready. Rendered at 390x844.
 */
export function SetupSkeleton({ step, coverUrl }: { step: number; coverUrl: string | null }) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0D0D0D]">
      {coverUrl ? (
        <img
          src={coverUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover transition-[opacity,filter] duration-500"
          style={{ opacity: step >= 2 ? 0.35 : 0, filter: `blur(${step >= 3 ? 4 : 12}px)` }}
        />
      ) : null}
      <div className="absolute left-4 top-[54px] h-11 w-11 animate-pulse rounded-full bg-[#1F1F1F]" />
      <div className="absolute inset-x-0 top-[13%] flex justify-center">
        <div className="h-24 w-56 animate-pulse rounded-[14px] bg-[#1F1F1F]" />
      </div>
      <div
        className="absolute left-1/2 top-[45.7%] h-[72px] w-[72px] -translate-x-1/2 rounded-[20px] transition-colors duration-500"
        style={{ background: step >= 3 ? "#3A3A3A" : "#1F1F1F" }}
      />
      <div className="absolute bottom-[86px] left-1/2 h-[84px] w-[84px] -translate-x-1/2 animate-pulse rounded-full bg-[#1F1F1F]" />
    </div>
  );
}
