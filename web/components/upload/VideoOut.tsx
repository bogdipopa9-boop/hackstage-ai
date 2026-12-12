"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PublicOutput } from "@/lib/data/outputs";
import { formatDuration } from "@/lib/client/format";
import { useMe } from "@/lib/client/me";
import { startDownload, withDownload } from "@/lib/client/share";
import { Avatar } from "@/components/profile/Avatar";

/** /v/[videoId] (BPVideoOut): player paused on the end credits, viewer highlighted, Save video / Share. */
export function VideoOut({ output }: { output: PublicOutput }) {
  const me = useMe((s) => s.me);
  const videoRef = useRef<HTMLVideoElement>(null);
  const started = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(output.duration_s ?? 0);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    void useMe.getState().load();
  }, []);

  const isMe = (c: { display_name: string | null; avatar_url: string | null }) =>
    !!me && ((!!me.avatar_url && c.avatar_url === me.avatar_url) || (!!me.display_name && c.display_name === me.display_name));
  const highlighted = output.credited.find(isMe) ?? null;
  const others = output.credited.filter((c) => c !== highlighted);
  const shown = others.slice(0, 4).map((c) => (c.display_name ?? "A fan").toUpperCase());
  const more = others.length - shown.length;
  const title = `${output.festival.name} ${output.kind === "reel" ? "reel" : "aftermovie"}`;

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      // The page opens paused on the end credits; the first Play starts the video from the top.
      if (!started.current) {
        v.currentTime = 0;
        started.current = true;
      }
      void v.play();
    } else v.pause();
  };

  // Storage serves the file as an attachment with ?download=, so no fetch (and no popup after an await).
  const save = () => {
    const name = `${output.festival.slug}-${output.kind}.mp4`;
    startDownload(withDownload(output.url, name), name);
  };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title, text: `I'm in the credits of the ${title}.`, url });
      else {
        await navigator.clipboard.writeText(url);
        setMsg("Link copied");
      }
    } catch {
      // share sheet dismissed
    }
  };

  const showCredits = !playing;

  return (
    <div className="relative mx-auto h-dvh min-h-[640px] w-full max-w-[560px] overflow-hidden bg-[#05070A] text-white">
      <video
        ref={videoRef}
        src={output.url}
        poster={output.thumbnail_url ?? undefined}
        playsInline
        preload="metadata"
        className="absolute inset-0 h-full w-full object-cover"
        style={{ filter: showCredits ? "brightness(0.35) blur(2px)" : "none" }}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (Number.isFinite(v.duration)) {
            setDuration(v.duration);
            v.currentTime = Math.max(0, v.duration - 3); // paused on the end credits
          }
        }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onClick={toggle}
      />

      {showCredits ? (
        <div className="pointer-events-none absolute inset-x-0 top-[210px] flex flex-col items-center gap-4 px-6 text-center">
          <div className="fest-heading text-[30px]">Filmed by the crowd</div>
          {highlighted ? (
            <div className="flex flex-col items-center gap-2">
              <Avatar
                url={highlighted.avatar_url}
                name={highlighted.display_name}
                size={92}
                style={{ boxShadow: "0 0 0 3px var(--c-primary)" }}
              />
              <span className="fest-heading text-[34px] text-fest-primary">{highlighted.display_name}</span>
            </div>
          ) : null}
          {shown.length ? (
            <div className="text-[13px] font-extrabold tracking-[0.05em] text-white/60">
              {shown.join(" · ")}
              {more > 0 ? ` · +${more}` : ""}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="absolute inset-x-5 bottom-[max(40px,calc(var(--safe-bottom)+16px))] flex flex-col gap-4">
        <div className="flex items-center gap-2.5 text-xs font-bold text-white/70">
          <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={toggle} className="flex h-9 w-9 items-center justify-center rounded-full bg-white">
            {playing ? (
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#000">
                <path d="M6 4h4v16H6zM14 4h4v16h-4z" />
              </svg>
            ) : (
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#000">
                <path d="M7 4l13 8-13 8z" />
              </svg>
            )}
          </button>
          <span className="tabular-nums">{formatDuration(time)}</span>
          <div className="relative h-4 flex-1">
            <div className="absolute top-1.5 h-1 w-full rounded-sm bg-white/20">
              <div className="h-1 rounded-sm bg-fest-primary" style={{ width: `${duration ? Math.min(100, (time / duration) * 100) : 0}%` }} />
            </div>
            <input
              type="range"
              aria-label="Scrub"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(time, duration || 0)}
              onChange={(e) => {
                const t = Number(e.currentTarget.value);
                if (videoRef.current) videoRef.current.currentTime = t;
                setTime(t);
              }}
              className="absolute inset-0 h-4 w-full cursor-pointer opacity-0"
            />
          </div>
          <span className="tabular-nums">{formatDuration(duration)}</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={save}
            className="h-[52px] rounded-fest-pill bg-fest-primary text-sm font-extrabold uppercase tracking-[0.05em] text-fest-on-primary"
          >
            Save video
          </button>
          <button
            type="button"
            onClick={share}
            className="h-[52px] rounded-fest-pill border border-white/20 bg-white/10 text-sm font-extrabold uppercase tracking-[0.05em] backdrop-blur-xl"
          >
            Share
          </button>
        </div>
        {msg ? <div className="text-center text-sm text-white/70">{msg}</div> : null}
        <Link href="/" className="p-1.5 text-center text-sm font-semibold text-white/70">
          All festivals
        </Link>
      </div>
    </div>
  );
}
