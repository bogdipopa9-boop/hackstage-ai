"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useUploads } from "@/lib/client/upload";
import { useFestival } from "@/components/festival/FestivalProvider";
import { FailedList } from "./FailedList";
import { SentView } from "./SentView";
import { UploadProgress } from "./UploadProgress";
import { NAV_NONE } from "@/components/app/PageTransition";

/** /f/[slug]/done: upload progress first (BPUploading), then "You're in." (BPSent); failures get Retry / Skip. */
export function DoneScreen() {
  const router = useRouter();
  const { festival } = useFestival();
  const phase = useUploads((s) => s.phase);
  const files = useUploads((s) => s.files);
  const sentCount = useUploads((s) => s.sentCount);
  const error = useUploads((s) => s.error);
  const fatal = useUploads((s) => s.fatal);
  const uploadSlug = useUploads((s) => s.slug);
  const [showSent, setShowSent] = useState(false);

  const nothing = phase === "idle" || uploadSlug !== festival.slug;
  useEffect(() => {
    if (nothing) router.replace(`/f/${festival.slug}`, { transitionTypes: [NAV_NONE] });
  }, [nothing, router, festival.slug]);

  if (nothing) return <div className="min-h-dvh bg-black" />;

  const failed = files.some((f) => f.status === "failed");
  if ((phase === "finished" || phase === "error") && failed) {
    return (
      <FailedList
        files={files}
        error={error}
        fatal={fatal}
        onRetry={() => useUploads.getState().retryFailed()}
        onSkip={() => {
          useUploads.getState().skipFailed();
          setShowSent(true);
        }}
      />
    );
  }
  if (showSent || (phase === "finished" && files.length === 0)) {
    return <SentView sentCount={sentCount} slug={festival.slug} />;
  }
  return <UploadProgress files={files} finished={phase === "finished"} onContinue={() => setShowSent(true)} />;
}
