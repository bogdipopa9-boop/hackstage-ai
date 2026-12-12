import { describe, expect, it } from "vitest";
import type { CreditedVideo, MySubmissionGroup } from "@/lib/data/me";
import { buildNotifications, mergeSeen, parseSeen, unreadIds } from "@/lib/client/notifications";

const group = (id: string, name: string): MySubmissionGroup => ({
  festival: { id, slug: id, name, cover_url: null },
  submissions: [],
});
const video = (id: string, festival_id: string, extra: Partial<CreditedVideo> = {}): CreditedVideo => ({
  id,
  festival_id,
  kind: "reel",
  url: `https://x/${id}.mp4`,
  thumbnail_url: null,
  duration_s: null,
  ...extra,
});

describe("notifications list (/me/notifications)", () => {
  it("makes one item per credited video, in the API order (newest first), linking to the video page", () => {
    const items = buildNotifications({
      festivals: [group("f1", "Beach, Please!"), group("f2", "Untold")],
      credited_videos: [
        video("v2", "f2", { kind: "aftermovie", duration_s: 125, thumbnail_url: "https://x/v2.jpg" }),
        video("v1", "f1"),
      ],
    });
    expect(items).toEqual([
      {
        id: "v2",
        href: "/v/v2",
        festivalName: "Untold",
        kindLabel: "Aftermovie",
        line: "Your clip is in the video · 2:05",
        thumbnailUrl: "https://x/v2.jpg",
      },
      {
        id: "v1",
        href: "/v/v1",
        festivalName: "Beach, Please!",
        kindLabel: "Reel",
        line: "Your clip is in the video",
        thumbnailUrl: null,
      },
    ]);
  });

  it("names a festival the fan no longer has clips at neutrally, and is empty without videos", () => {
    expect(buildNotifications({ festivals: [], credited_videos: [video("v1", "gone")] })[0].festivalName).toBe("A festival");
    expect(buildNotifications({ festivals: [group("f1", "Untold")], credited_videos: [] })).toEqual([]);
  });
});

describe("unread dot", () => {
  it("lists ids not seen yet, keeping order and dropping repeats", () => {
    expect(unreadIds(["a", "b", "c"], ["b"])).toEqual(["a", "c"]);
    expect(unreadIds(["a", "a"], [])).toEqual(["a"]);
    expect(unreadIds(["a"], ["a"])).toEqual([]);
    expect(unreadIds([], ["a"])).toEqual([]);
  });

  it("merges the seen set: new ids first, no repeats, capped", () => {
    expect(mergeSeen(["a", "b"], ["c", "a"])).toEqual(["c", "a", "b"]);
    expect(mergeSeen([], [])).toEqual([]);
    expect(mergeSeen(["x", "y", "z"], ["a", "b"], 3)).toEqual(["a", "b", "x"]);
    // After merging, nothing in the list is unread any more.
    expect(unreadIds(["c", "a"], mergeSeen(["b"], ["c", "a"]))).toEqual([]);
  });

  it("reads anything unexpected in storage as nothing seen", () => {
    expect(parseSeen(null)).toEqual([]);
    expect(parseSeen("")).toEqual([]);
    expect(parseSeen("not json")).toEqual([]);
    expect(parseSeen('{"a":1}')).toEqual([]);
    expect(parseSeen('["a",2,null,"b"]')).toEqual(["a", "b"]);
  });
});
