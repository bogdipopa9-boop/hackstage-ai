import { Avatar } from "@/components/profile/Avatar";

/** End-credits preview card: the attendee highlighted among the crowd (placeholders). The accent ring marking "you" is the card's only colour. */
export function CreditsPreview({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  return (
    <div className="flex flex-col items-center gap-3.5 rounded-[18px] border border-[#1F1F1F] bg-[#0C0C0C] px-[18px] py-[22px]">
      <div className="text-xs font-semibold tracking-[0.08em] text-[#8A8A8A]">PREVIEW · END CREDITS</div>
      <div className="fest-heading text-[26px]">Filmed by the crowd</div>
      <div className="grid w-full grid-cols-4 gap-x-1.5 gap-y-3">
        <div className="flex flex-col items-center gap-1.5">
          <Avatar url={avatarUrl} name={name} size={50} style={{ boxShadow: "0 0 0 2px var(--c-primary)" }} />
          <span className="max-w-full truncate text-[11px] font-extrabold uppercase">{name || "You"}</span>
        </div>
        {[0, 1, 2].map((i) => (
          <div key={i} aria-hidden="true" className="flex flex-col items-center gap-1.5">
            <span className="h-[50px] w-[50px] rounded-full bg-[#141414]" />
            <span className="h-2 w-12 rounded bg-[#141414]" />
          </div>
        ))}
      </div>
    </div>
  );
}
