import { describe, expect, it } from "vitest";
import { festivalStoragePlan } from "@/lib/data/festival-delete";

const OWNER = "11111111-1111-4111-8111-111111111111";
const FID = "22222222-2222-4222-8222-222222222222";

const festival = (cover: string | null, logo: string | null) => ({ id: FID, owner_id: OWNER, cover_path: cover, logo_path: logo });

describe("festivalStoragePlan", () => {
  it("collects clips, outputs, thumbnails and stray job files, without duplicates", () => {
    const plan = festivalStoragePlan({
      festival: festival(null, null),
      mediaPaths: [`${FID}/s1/a.mp4`, `${FID}/s1/a.mp4`, `${FID}/s2/b.jpg`],
      outputs: [
        { storage_path: `${FID}/j1/o.mp4`, thumbnail_path: `${FID}/j1/o.jpg` },
        { storage_path: `${FID}/j2/o.mp4`, thumbnail_path: null },
      ],
      outputStrays: [`${FID}/j1/o.mp4`, `${FID}/j3/left.mp4`],
      keepCovers: [],
    });
    expect(plan.media).toEqual([`${FID}/s1/a.mp4`, `${FID}/s2/b.jpg`]);
    expect(plan.outputs).toEqual([`${FID}/j1/o.mp4`, `${FID}/j1/o.jpg`, `${FID}/j2/o.mp4`, `${FID}/j3/left.mp4`]);
    expect(plan.covers).toEqual([]);
  });

  it("removes the owner's own cover and logo uploads", () => {
    const cover = `org-uploads/${OWNER}/c.jpg`;
    const logo = `${FID}/logo.png`;
    const plan = festivalStoragePlan({ festival: festival(cover, logo), mediaPaths: [], outputs: [], outputStrays: [], keepCovers: [] });
    expect(plan.covers).toEqual([cover, logo]);
  });

  it("keeps a cover another festival still shows, and never touches paths outside the festival's folders", () => {
    const shared = `org-uploads/${OWNER}/shared.jpg`;
    const foreign = `org-uploads/33333333-3333-4333-8333-333333333333/x.jpg`;
    const plan = festivalStoragePlan({
      festival: festival(shared, foreign),
      mediaPaths: [],
      outputs: [],
      outputStrays: [],
      keepCovers: [shared, null],
    });
    expect(plan.covers).toEqual([]);
  });

  it("rejects path traversal in cover paths", () => {
    const plan = festivalStoragePlan({
      festival: festival(`org-uploads/${OWNER}/../other/x.jpg`, null),
      mediaPaths: [],
      outputs: [],
      outputStrays: [],
      keepCovers: [],
    });
    expect(plan.covers).toEqual([]);
  });
});
