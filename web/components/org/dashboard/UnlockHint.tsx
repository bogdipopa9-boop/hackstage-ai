import { formatCount } from "@/lib/client/media-filter";

/** Spec 05 GUESS threshold: shown as a hint only, the New video button stays enabled. */
export const FIRST_VIDEO_CLIPS = 50;

export function UnlockHint({ clips, dashed = false }: { clips: number; dashed?: boolean }) {
  const pct = Math.min(100, Math.round((clips / FIRST_VIDEO_CLIPS) * 100));
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl ${
        dashed ? "border border-dashed border-[#2A2A2A] p-9" : "border border-[#1F1F1F] bg-[#0C0C0C] px-5 py-4"
      }`}
    >
      <div>
        <div className={dashed ? "text-[17px] font-semibold" : "text-[15px] font-semibold"}>
          Your first video unlocks at {FIRST_VIDEO_CLIPS} clips
        </div>
        <div className="mt-1 text-sm text-[#8A8A8A]">
          {formatCount(clips)} of {FIRST_VIDEO_CLIPS} so far{dashed ? "" : ". You can already try one with fewer."}
        </div>
      </div>
      <div className="h-1.5 w-full max-w-[220px] rounded-[3px] bg-[#1F1F1F]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Clips towards your first video">
        <div className="h-1.5 rounded-[3px] bg-white" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
