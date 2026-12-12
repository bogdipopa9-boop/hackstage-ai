import type { ProfileTab } from "@/lib/client/profile-tabs";

/** Segmented "You're in · N | Sent · N" switch on /me (tabs; the panel below is `profile-panel`). */
export function ProfileTabs({
  tab,
  counts,
  onPick,
}: {
  tab: ProfileTab;
  counts: { videos: number; clips: number };
  onPick: (t: ProfileTab) => void;
}) {
  const items: { id: ProfileTab; label: string; n: number }[] = [
    { id: "in", label: "You're in", n: counts.videos },
    { id: "sent", label: "Sent", n: counts.clips },
  ];
  return (
    <div role="tablist" aria-label="Your videos and clips" className="grid grid-cols-2 gap-1 rounded-[14px] border border-[#1F1F1F] bg-[#0C0C0C] p-1">
      {items.map((it) => {
        const on = it.id === tab;
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            id={`profile-tab-${it.id}`}
            aria-selected={on}
            aria-controls="profile-panel"
            onClick={() => onPick(it.id)}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-[10px] text-sm font-semibold transition-colors ${
              on ? "bg-white text-black" : "text-[#BDBDBD]"
            }`}
          >
            {it.label}
            <span className={on ? "text-[#5A5A5A]" : "text-[#6A6A6A]"}>{it.n}</span>
          </button>
        );
      })}
    </div>
  );
}
