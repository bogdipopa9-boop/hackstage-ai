"use client";

import type { JobWithOutputs, OutputItem } from "@/lib/client/video-jobs";
import { featuredJob } from "@/lib/client/video-jobs";
import type { MediaStats } from "@/lib/client/media-filter";
import { BTN_WHITE, SECTION_LABEL } from "../styles";
import { EmptyState } from "./EmptyState";
import { FeaturedVideo } from "./FeaturedVideo";
import { PlusIcon } from "./icons";
import { FIRST_VIDEO_CLIPS, UnlockHint } from "./UnlockHint";
import { VideoRow } from "./VideoRow";

/** Videos tab (default): featured video, all videos with live status, New video. */
export function VideosTab({
  festival,
  stats,
  jobs,
  jobsStatus,
  newJobIds,
  onNewVideo,
  onRetry,
  onTogglePublic,
  onPublish,
}: {
  festival: { slug: string; name: string; is_published: boolean };
  stats: MediaStats;
  jobs: JobWithOutputs[];
  jobsStatus: "loading" | "ready" | "error";
  newJobIds: string[];
  onNewVideo: () => void;
  onRetry: (jobId: string) => Promise<void>;
  onTogglePublic: (output: OutputItem, next: boolean) => Promise<void>;
  onPublish: () => Promise<void>;
}) {
  // Jobs need clips, so a festival without any clip has no videos either: show the empty state at once.
  const noClipsEver = stats.total === 0 && stats.hidden === 0;
  if (noClipsEver && jobs.length === 0) {
    return <EmptyState slug={festival.slug} name={festival.name} published={festival.is_published} onPublish={onPublish} />;
  }
  const featured = featuredJob(jobs);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 text-[28px] font-bold md:text-[30px]">Videos</h1>
          <div className="mt-1 text-sm text-[#8A8A8A]">Made from your crowd&rsquo;s clips. Download, share, post.</div>
        </div>
        <button type="button" onClick={onNewVideo} className={`${BTN_WHITE} hidden md:inline-flex`}>
          <PlusIcon />
          New video
        </button>
      </div>

      {stats.total < FIRST_VIDEO_CLIPS ? <UnlockHint clips={stats.total} /> : null}

      {featured ? (
        <FeaturedVideo job={featured} output={featured.outputs[0]} festivalName={festival.name} onTogglePublic={onTogglePublic} />
      ) : jobsStatus === "loading" ? (
        <div className="h-[230px] animate-pulse rounded-[20px] bg-[#0C0C0C] md:h-[432px]" aria-busy="true" />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-dashed border-[#2A2A2A] p-8">
          <div>
            <div className="text-[17px] font-semibold">No finished videos yet</div>
            <div className="mt-1 text-sm text-[#8A8A8A]">
              {jobs.length ? "Your first one shows here as soon as it's ready." : "Pick a format and a vibe, we cut it from your crowd's clips."}
            </div>
          </div>
          {jobs.length === 0 ? (
            <button type="button" onClick={onNewVideo} className={BTN_WHITE}>
              <PlusIcon />
              Make your first video
            </button>
          ) : null}
        </div>
      )}

      <section className="flex flex-col">
        <div className={`${SECTION_LABEL} pb-2.5`}>ALL VIDEOS</div>
        {jobsStatus === "error" ? (
          <div className="border-t border-[#1F1F1F] py-4 text-sm text-[#8A8A8A]">Couldn&rsquo;t load your videos. Refresh to try again.</div>
        ) : jobs.length === 0 && jobsStatus === "ready" ? (
          <div className="border-t border-[#1F1F1F] py-4 text-sm text-[#8A8A8A]">Nothing here yet.</div>
        ) : (
          <div className="border-b border-[#1F1F1F]">
            {jobs.map((j) => (
              <VideoRow key={j.id} job={j} festivalName={festival.name} isNew={newJobIds.includes(j.id)} onRetry={onRetry} />
            ))}
          </div>
        )}
      </section>

      <button
        type="button"
        onClick={onNewVideo}
        className="fixed bottom-[calc(max(16px,var(--safe-bottom))+84px)] right-4 z-30 flex h-[52px] items-center gap-2 rounded-2xl bg-white px-5 text-[15px] font-bold text-black md:hidden"
      >
        <PlusIcon />
        New video
      </button>
    </div>
  );
}
