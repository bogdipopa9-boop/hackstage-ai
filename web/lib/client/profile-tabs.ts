/** The two lists on /me: videos you're in, clips you sent. */
export type ProfileTab = "in" | "sent";

/**
 * What the lists area of /me shows. `loading` until GET /api/me/submissions answers; `empty` when the
 * fan neither sent a clip nor is part of a video (one card with "Explore festivals"); otherwise tabs,
 * opening on the one the fan picked, else "You're in" when there is a video, else "Sent".
 */
export function profileLists(
  counts: { videos: number; clips: number } | null,
  picked: ProfileTab | null,
): { kind: "loading" } | { kind: "empty" } | { kind: "tabs"; tab: ProfileTab } {
  if (counts === null) return { kind: "loading" };
  if (counts.videos === 0 && counts.clips === 0) return { kind: "empty" };
  return { kind: "tabs", tab: picked ?? (counts.videos > 0 ? "in" : "sent") };
}
