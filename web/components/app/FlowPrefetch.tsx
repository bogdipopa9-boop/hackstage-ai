"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";

/** Every screen of the fan flow under /f/[slug]. */
const STEPS = ["", "/review", "/artist", "/submit", "/done"];

/**
 * Prefetches the fan-flow screens of the current festival, so each step is in the router cache
 * before the tap. <Link>s prefetch themselves (in production) when they scroll into view, but the
 * camera → review, artist → submit and submit → done steps are router.push calls, which only
 * prefetch when asked. The pages are tiny static segments under the shared festival layout, so this
 * is cheap. Prefetching is a no-op in `next dev`.
 */
export function FlowPrefetch() {
  const router = useRouter();
  const { slug } = useParams<{ slug?: string }>();
  useEffect(() => {
    if (!slug) return;
    for (const step of STEPS) router.prefetch(`/f/${slug}${step}`);
  }, [router, slug]);
  return null;
}
