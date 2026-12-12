import Link from "next/link";
import type { MyVideo } from "@/lib/data/me";
import { formatDuration } from "@/lib/client/format";

/** "You're in" on /me: one row per finished video the fan is part of, opening /v/:id. */
export function MyVideoList({ videos }: { videos: MyVideo[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {videos.map((v) => (
        <li key={v.id}>
          <Link href={`/v/${v.id}`} className="flex items-center gap-3 rounded-2xl border border-[#1F1F1F] bg-[#0C0C0C] p-2.5">
            <span className="h-16 w-12 shrink-0 overflow-hidden rounded-[10px] bg-[#141414]">
              {v.thumbnail_url ? (
                <img src={v.thumbnail_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <video src={`${v.url}#t=0.5`} muted playsInline preload="metadata" aria-hidden="true" className="h-full w-full object-cover" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">
                {v.festival.name} · {v.kind === "reel" ? "Reel" : "Aftermovie"}
              </span>
              <span className="block text-[13px] text-[#8A8A8A]">
                {v.credited ? "You're in the credits" : "Made with your clips"}
                {v.duration_s ? ` · ${formatDuration(v.duration_s)}` : ""}
              </span>
            </span>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A8A8A" strokeWidth="2.2" strokeLinecap="round">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </Link>
        </li>
      ))}
    </ul>
  );
}
