import { describe, expect, it } from "vitest";
import { fanLogOut } from "@/lib/client/log-out";
import { useMediaStore, type MediaItem } from "@/lib/client/media-store";
import { useMe } from "@/lib/client/me";
import { useUploads, type UploadFile } from "@/lib/client/upload";
import { FAN_SETTINGS_DEFAULTS } from "@/lib/fan-settings";

describe("fan log out", () => {
  it("forgets the profile and clears the device's clips and upload queue", async () => {
    const file = new File(["x"], "clip.mp4", { type: "video/mp4" });
    useMe.setState({
      me: {
        id: "u1",
        kind: "attendee",
        display_name: "Ana",
        avatar_url: null,
        notify_email: null,
        role: null,
        onboarded: true,
        kind_chosen: true,
        ...FAN_SETTINGS_DEFAULTS,
      },
      status: "ready",
    });
    useMediaStore.setState({
      items: [{ id: "m1", file, url: "blob:clip", type: "video", mime: "video/mp4", size: 1, issue: null } as MediaItem],
    });
    useUploads.setState({
      slug: "beach-please",
      festivalId: "f1",
      phase: "finished",
      sentCount: 1,
      files: [{ key: "k1", name: "clip.mp4", file, previewUrl: "blob:clip", type: "video", mime: "video/mp4", size: 1, status: "done", progress: 1 } as UploadFile],
    });

    await fanLogOut(); // no Supabase env in tests: sign-out itself is a no-op

    expect(useMe.getState()).toMatchObject({ me: null, status: "idle" });
    expect(useMediaStore.getState().items).toEqual([]);
    expect(useUploads.getState()).toMatchObject({ files: [], slug: null, festivalId: null, phase: "idle", sentCount: 0 });
  });
});
