import { Avatar } from "@/components/profile/Avatar";

/** End-credits preview card: the attendee highlighted among the crowd (placeholders). */
export function CreditsPreview({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  return (
    <div className="flex flex-col items-center gap-3.5 rounded-[20px] border border-white/10 bg-[#05070A] px-[18px] py-[22px]">
      <div className="text-[11px] font-extrabold tracking-[0.1em] text-white/50">PREVIEW · END CREDITS</div>
      <div className="fest-heading text-[26px]">Filmed by the crowd</div>
      <div className="grid w-full grid-cols-4 gap-x-1.5 gap-y-3">
        <div className="flex flex-col items-center gap-1.5">
          <Avatar url={avatarUrl} name={name} size={50} style={{ boxShadow: "0 0 0 2px var(--c-primary)" }} />
          <span className="max-w-full truncate text-[11px] font-extrabold uppercase">{name || "You"}</span>
        </div>
        {[0, 1, 2].map((i) => (
          <div key={i} aria-hidden="true" className="flex flex-col items-center gap-1.5">
            <span className="h-[50px] w-[50px] rounded-full bg-white/10" />
            <span className="h-2 w-12 rounded bg-white/10" />
          </div>
        ))}
      </div>
    </div>
  );
}
