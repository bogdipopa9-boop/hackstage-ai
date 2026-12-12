import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import { getPublicFestival } from "@/lib/data/festivals";
import { getPublicOutput } from "@/lib/data/outputs";
import { isUuid } from "@/lib/api/paths";
import { festivalStyle, parseTheme } from "@/lib/theme/v2";
import { FestivalFonts } from "@/components/festival/FestivalFonts";
import { NotConfigured } from "@/components/NotConfigured";
import { VideoOut } from "@/components/upload/VideoOut";

type Props = { params: Promise<{ videoId: string }> };

/** "Your video is out", themed by the video's festival. */
export default function VideoPage({ params }: Props) {
  return (
    <main className="flex flex-1 flex-col bg-black">
      <Suspense fallback={<div className="min-h-dvh bg-black" />}>
        <Video params={params} />
      </Suspense>
    </main>
  );
}

async function Video({ params }: Props) {
  const { videoId } = await params;
  await connection();
  if (!isSupabaseConfigured()) return <NotConfigured what="This video" />;
  if (!isUuid(videoId)) notFound();
  const output = await getPublicOutput(videoId);
  if (!output) notFound();
  const festival = await getPublicFestival(output.festival.id);
  const theme = parseTheme(festival?.theme ?? null);
  return (
    <div className="fest-fade flex flex-1 flex-col bg-black text-white font-fest-body" style={festivalStyle(theme)}>
      <FestivalFonts theme={theme} />
      <VideoOut output={output} />
    </div>
  );
}
