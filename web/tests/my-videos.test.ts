import { describe, expect, it } from "vitest";
import { videosImIn } from "@/lib/data/me";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const F1 = "f1";
const F2 = "f2";

const output = (id: string, job_id: string, extra: Partial<Parameters<typeof videosImIn>[0]["outputs"][number]> = {}) => ({
  id,
  job_id,
  festival_id: F1,
  credited_ids: [] as string[],
  is_public: true,
  created_at: "2026-12-10T10:00:00Z",
  ...extra,
});

const run = (input: Partial<Parameters<typeof videosImIn>[0]>) =>
  videosImIn({ userId: ME, outputs: [], jobs: [], myMediaIds: [], publishedFestivalIds: new Set([F1, F2]), ...input }).map(
    (v) => [v.output.id, v.credited],
  );

describe("videosImIn (profile: videos you're in)", () => {
  it("counts a video that credits you, even with no clips left (clips removed later)", () => {
    expect(run({ outputs: [output("o1", "j1", { credited_ids: [OTHER, ME] })] })).toEqual([["o1", true]]);
  });

  it("counts a video made from a job one of your clips was sent to, marked as not credited", () => {
    expect(
      run({
        outputs: [output("o1", "j1"), output("o2", "j2")],
        jobs: [
          { id: "j1", media_ids: ["m-other", "m-mine"] },
          { id: "j2", media_ids: ["m-other"] },
        ],
        myMediaIds: ["m-mine"],
      }),
    ).toEqual([["o1", false]]);
  });

  it("skips private videos and videos of unpublished festivals (their /v page would not open)", () => {
    expect(
      run({
        outputs: [
          output("private", "j1", { credited_ids: [ME], is_public: false }),
          output("draft", "j1", { credited_ids: [ME], festival_id: "unpublished" }),
        ],
      }),
    ).toEqual([]);
  });

  it("skips videos you are neither credited in nor sent clips to", () => {
    expect(
      run({ outputs: [output("o1", "j1", { credited_ids: [OTHER] })], jobs: [{ id: "j1", media_ids: ["x"] }], myMediaIds: ["m"] }),
    ).toEqual([]);
  });

  it("lists each video once (found both ways), newest first", () => {
    const old = output("old", "j1", { credited_ids: [ME], created_at: "2026-12-01T10:00:00Z" });
    const fresh = output("new", "j2", { festival_id: F2, created_at: "2026-12-11T10:00:00Z" });
    expect(
      run({
        outputs: [old, fresh, old, fresh],
        jobs: [
          { id: "j1", media_ids: ["m"] },
          { id: "j2", media_ids: ["m"] },
        ],
        myMediaIds: ["m"],
      }),
    ).toEqual([
      ["new", false],
      ["old", true],
    ]);
  });
});
