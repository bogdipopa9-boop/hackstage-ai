import type { Credited } from "@/lib/data/outputs";
import { creditedNames } from "@/lib/client/job-status";
import { Avatar } from "@/components/profile/Avatar";

/** Avatar stack + "Alex M., Andrei P., Maria D. and 44 more" (credited contributors). */
export function CreditedStack({ credited }: { credited: Credited[] }) {
  if (credited.length === 0) return <div className="text-[13px] text-[#8A8A8A]">No one credited yet.</div>;
  return (
    <div className="flex flex-wrap items-center gap-y-2">
      <div className="flex items-center">
        {credited.slice(0, 8).map((c, i) => (
          <Avatar
            key={i}
            url={c.avatar_url}
            name={c.display_name}
            size={34}
            className="-mr-2 border-2 border-[#0C0C0C] bg-[#222]"
          />
        ))}
      </div>
      <span className="ml-[18px] text-[13px] text-[#BDBDBD]">{creditedNames(credited.map((c) => c.display_name))}</span>
    </div>
  );
}
