// Settings → Delete festival (spec 05, added 12 Dec): the type-the-name check and the warning line.

import { formatCount } from "./media-filter";

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** True when the typed text is the festival name (trimmed, spaces collapsed, any case). An empty name never matches. */
export function confirmMatches(typed: string, name: string): boolean {
  const want = norm(name);
  return want !== "" && norm(typed) === want;
}

const plural = (n: number, one: string, many: string) => `${formatCount(n)} ${n === 1 ? one : many}`;

/** "This deletes the festival page, the 42 clips fans sent and 3 videos. It can't be undone." */
export function deleteWarning(clips: number, videos: number): string {
  const parts = ["the festival page"];
  if (clips > 0) parts.push(clips === 1 ? "the 1 clip fans sent" : `the ${plural(clips, "clip", "clips")} fans sent`);
  if (videos > 0) parts.push(plural(videos, "video", "videos"));
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `This deletes ${list}. It can't be undone.`;
}
