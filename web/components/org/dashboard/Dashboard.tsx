"use client";

import { useCallback, useMemo, useState } from "react";
import type { OwnFestival } from "@/lib/data/festivals";
import type { Me } from "@/lib/data/me";
import { festivalAccent, parseTheme } from "@/lib/theme/v2";
import type { MediaStatus, MediaType } from "@/lib/types/db";
import type { DashboardTab } from "@/lib/client/dashboard-tabs";
import { applyStatusChange, type MediaStats } from "@/lib/client/media-filter";
import { toSwitcherFestival, type SwitcherFestival } from "@/lib/client/festival-switcher";
import { patchFestival, useOwnFestival } from "@/lib/client/org-festival";
import { useVideoJobs } from "@/lib/client/video-jobs";
import { AccountTab } from "./AccountTab";
import { InboxTab } from "./InboxTab";
import { ListingTab } from "./ListingTab";
import { NewVideoModal } from "./NewVideoModal";
import { PhoneHeader, PhoneTabBar } from "./PhoneNav";
import { Sidebar } from "./Sidebar";
import { ThemeTab } from "./ThemeTab";
import { VideosTab } from "./VideosTab";

/** Desktop column width per tab, centered right of the sidebar: forms stay narrow, grids get room. */
const TAB_WIDTH: Record<DashboardTab, string> = {
  videos: "md:max-w-[1080px]",
  inbox: "md:max-w-[1200px]",
  listing: "md:max-w-[640px]",
  theme: "md:max-w-[1000px]",
  account: "md:max-w-[640px]",
};

/**
 * /org/festivals/:id (spec 05 Festival dashboard): neutral CROWDCUT style, only the festival logo +
 * name are branded. Sidebar on desktop, header + bottom bar on the phone (OrgPhone).
 */
export function Dashboard({
  initialFestival,
  festivals,
  me: initialMe,
  email,
  stats: initialStats,
  initialTab,
}: {
  initialFestival: OwnFestival;
  /** All the organizer's festivals, for the switcher (spec 05). */
  festivals: readonly SwitcherFestival[];
  me: Me;
  email: string | null;
  stats: MediaStats;
  initialTab: DashboardTab;
}) {
  const { festival, update, refresh, regenerate, generateError } = useOwnFestival(initialFestival);
  const theme = useMemo(() => parseTheme(festival.theme), [festival.theme]);
  const current = useMemo(() => toSwitcherFestival(festival), [festival]);
  const [tab, setTab] = useState<DashboardTab>(initialTab);
  const [me, setMe] = useState(initialMe);
  const [stats, setStats] = useState(initialStats);
  const [wizard, setWizard] = useState(false);
  const [newJobIds, setNewJobIds] = useState<string[]>([]);
  const videos = useVideoJobs(festival.id);

  const go = useCallback((t: DashboardTab) => {
    setTab(t);
    window.history.replaceState(null, "", t === "videos" ? window.location.pathname : `?tab=${t}`);
    window.scrollTo({ top: 0 });
  }, []);

  const setPublished = useCallback(
    async (next: boolean) => {
      await patchFestival(festival.id, { is_published: next });
      update({ is_published: next });
    },
    [festival.id, update],
  );

  const onStatusChange = useCallback((type: MediaType, from: MediaStatus, to: MediaStatus) => {
    setStats((s) => applyStatusChange(s, type, from, to));
  }, []);

  const closeWizard = useCallback(() => setWizard(false), []);

  return (
    <div className="flex min-h-dvh flex-1 bg-black text-white">
      <Sidebar
        festival={festival}
        theme={theme}
        festivals={festivals}
        current={current}
        tab={tab}
        counts={{ videos: videos.jobs.length, inbox: stats.total }}
        me={me}
        email={email}
        onTab={go}
      />
      <main className="min-w-0 flex-1 px-4 pb-[calc(max(16px,var(--safe-bottom))+128px)] pt-[var(--top)] md:px-9 md:pb-10 md:pt-7 xl:px-12 xl:pt-10">
        <div className={`mx-auto w-full ${TAB_WIDTH[tab]}`}>
          <PhoneHeader festival={festival} theme={theme} festivals={festivals} current={current} tab={tab} />
          {tab === "videos" ? (
            <VideosTab
              festival={festival}
              accent={festivalAccent(theme).accent}
              stats={stats}
              jobs={videos.jobs}
              jobsStatus={videos.status}
              newJobIds={newJobIds}
              onNewVideo={() => setWizard(true)}
              onRetry={videos.retry}
              onTogglePublic={videos.setOutputPublic}
              onPublish={() => setPublished(true)}
            />
          ) : tab === "inbox" ? (
            <InboxTab festivalId={festival.id} stats={stats} onStatusChange={onStatusChange} />
          ) : tab === "listing" ? (
            <ListingTab festival={festival} onSaved={refresh} onPublishChange={setPublished} />
          ) : tab === "theme" ? (
            <ThemeTab festival={festival} onRegenerate={regenerate} generateError={generateError} onSaved={update} />
          ) : (
            <AccountTab
              me={me}
              email={email}
              festival={festival}
              clips={stats.total}
              videos={videos.jobs.length}
              onMe={setMe}
              onPublishChange={setPublished}
              onOpenListing={() => go("listing")}
            />
          )}
        </div>
      </main>
      <PhoneTabBar tab={tab} onTab={go} />
      {wizard ? (
        <NewVideoModal
          startsOn={festival.starts_on}
          endsOn={festival.ends_on}
          clips={stats.total}
          contributors={stats.contributors}
          onClose={closeWizard}
          onCreate={async (body) => {
            const job = await videos.create(body);
            setNewJobIds((ids) => [...ids, job.id]);
            setWizard(false);
            go("videos");
          }}
        />
      ) : null}
    </div>
  );
}
