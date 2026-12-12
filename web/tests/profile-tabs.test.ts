import { describe, expect, it } from "vitest";
import { profileLists } from "@/lib/client/profile-tabs";

describe("profileLists (/me: You're in / Sent)", () => {
  it("is loading until the lists arrive", () => {
    expect(profileLists(null, null)).toEqual({ kind: "loading" });
  });

  it("is the empty card (Explore festivals) with no clips and no videos", () => {
    expect(profileLists({ videos: 0, clips: 0 }, null)).toEqual({ kind: "empty" });
    expect(profileLists({ videos: 0, clips: 0 }, "sent")).toEqual({ kind: "empty" });
  });

  it("opens on You're in when there is a video, else on Sent", () => {
    expect(profileLists({ videos: 2, clips: 5 }, null)).toEqual({ kind: "tabs", tab: "in" });
    expect(profileLists({ videos: 1, clips: 0 }, null)).toEqual({ kind: "tabs", tab: "in" });
    expect(profileLists({ videos: 0, clips: 3 }, null)).toEqual({ kind: "tabs", tab: "sent" });
  });

  it("keeps the tab the fan picked, even an empty one", () => {
    expect(profileLists({ videos: 2, clips: 5 }, "sent")).toEqual({ kind: "tabs", tab: "sent" });
    expect(profileLists({ videos: 0, clips: 3 }, "in")).toEqual({ kind: "tabs", tab: "in" });
  });
});
