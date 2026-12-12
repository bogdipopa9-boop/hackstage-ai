import { describe, expect, it } from "vitest";
import {
  countdownText,
  dragKindOf,
  grabOffset,
  heldKinds,
  holdOf,
  holdsReducer,
  isIdle,
  isTrimming,
  moveHold,
  NO_HOLDS,
  pillText,
  type Holds,
} from "@/lib/client/trim-strip";
import { MIN_TRIM_FRACTION } from "@/lib/trim";

describe("review pill (V2Review)", () => {
  const clip = { video: true, start: 1, end: 8, trimming: false };

  it("counts down the time left in the kept part, rounded up", () => {
    expect(pillText({ ...clip, time: 1 })).toBe("0:07");
    expect(pillText({ ...clip, time: 1.2 })).toBe("0:07"); // 6.8 left
    expect(pillText({ ...clip, time: 2 })).toBe("0:06");
    expect(pillText({ ...clip, time: 7.5 })).toBe("0:01");
    expect(pillText({ ...clip, time: 7.94 })).toBe("0:01"); // never 0:00 while something is left
  });

  it("starts over at the kept length where playback loops or stands outside the kept part", () => {
    expect(pillText({ ...clip, time: 7.97 })).toBe("0:07"); // at the very end: play restarts from start
    expect(pillText({ ...clip, time: 8 })).toBe("0:07");
    expect(pillText({ ...clip, time: 0.4 })).toBe("0:07"); // before the kept start
  });

  it("shows the kept length while a handle is dragged, PHOTO for photos", () => {
    expect(pillText({ ...clip, time: 5, trimming: true })).toBe("0:07");
    expect(pillText({ ...clip, end: 7.6, time: 5, trimming: true })).toBe("0:07"); // 6.6 rounds
    expect(pillText({ video: false, start: 0, end: 0, time: 0, trimming: false })).toBe("PHOTO");
    expect(pillText({ video: true, start: 0, end: 0, time: 0, trimming: false })).toBe("0:01"); // length unknown
  });

  it("formats whole seconds as m:ss without float noise", () => {
    expect(countdownText(7.0000001)).toBe("0:07");
    expect(countdownText(0.01)).toBe("0:01");
    expect(countdownText(59.5)).toBe("1:00");
    expect(countdownText(75)).toBe("1:15");
    expect(countdownText(0)).toBe("0:00");
    expect(countdownText(-1)).toBe("0:00");
  });
});

describe("trim strip: several fingers", () => {
  const D = 10;
  const GAP = D * MIN_TRIM_FRACTION;
  const down = (s: Holds, pointer: number, which: "start" | "end" | "scrub", off = 0) =>
    holdsReducer(s, { type: "down", pointer, which, off });
  const up = (s: Holds, pointer: number) => holdsReducer(s, { type: "up", pointer });

  it("lets two fingers drag the two handles at the same time, each only its own", () => {
    let trim = { start: 0, end: 10 };
    let s = down(NO_HOLDS, 1, "start", grabOffset("start", 0.02, trim, D)); // grabbed 0.2 s right of the edge
    s = down(s, 2, "end", grabOffset("end", 0.98, trim, D));
    expect(heldKinds(s)).toEqual({ start: true, end: true, scrub: false });
    expect(isTrimming(s)).toBe(true);

    // Interleaved moves, each applied to the latest trim (as the store hands it back).
    const step = (pointer: number, f: number) => {
      const h = holdOf(s, pointer);
      if (!h) return;
      const r = moveHold(h, f, trim, D, GAP);
      if (r.trim) trim = r.trim;
      return r.at;
    };
    expect(step(1, 0.22)).toBeCloseTo(2);
    expect(step(2, 0.78)).toBeCloseTo(8);
    expect(trim.start).toBeCloseTo(2); // finger 2 didn't undo finger 1
    expect(step(1, 0.32)).toBeCloseTo(3);
    expect(trim).toEqual({ start: expect.closeTo(3), end: expect.closeTo(8) });

    // Finger 1 lifts; finger 2 keeps the end handle.
    s = up(s, 1);
    expect(holdOf(s, 1)).toBeUndefined();
    expect(dragKindOf(s)).toBe("end");
    expect(isIdle(s)).toBe(false);
    expect(step(1, 0.1)).toBeUndefined(); // a lifted finger moves nothing
    step(2, 0.68);
    expect(trim).toEqual({ start: expect.closeTo(3), end: expect.closeTo(7) });

    s = up(s, 2);
    expect(isIdle(s)).toBe(true);
    expect(s.trimmed).toBe(true); // play resumes from the kept start
  });

  it("keeps the handles a minimum gap apart when the fingers cross", () => {
    const trim = { start: 4, end: 6 };
    expect(moveHold({ which: "start", off: 0 }, 0.9, trim, D, GAP)).toEqual({ trim: { start: 5, end: 6 }, at: 5 });
    expect(moveHold({ which: "end", off: 0 }, 0.1, trim, D, GAP)).toEqual({ trim: { start: 4, end: 5 }, at: 5 });
    expect(moveHold({ which: "end", off: 0 }, 1.4, trim, D, GAP).trim).toEqual({ start: 4, end: 10 });
    expect(moveHold({ which: "start", off: 0 }, -0.3, trim, D, GAP).trim).toEqual({ start: 0, end: 6 });
  });

  it("ignores a second finger on a handle that is already held", () => {
    const s = down(NO_HOLDS, 1, "start");
    expect(down(s, 2, "start")).toBe(s);
    expect(down(s, 1, "end")).toBe(s); // a pointer keeps what it went down on
  });

  it("ignores scrubbing while a handle is held; a handle takes over from a scrub", () => {
    const held = down(NO_HOLDS, 1, "end");
    expect(down(held, 2, "scrub")).toBe(held);

    let s = down(NO_HOLDS, 3, "scrub");
    expect(dragKindOf(s)).toBe("scrub");
    expect(s.trimmed).toBe(false);
    s = down(s, 4, "start");
    expect(holdOf(s, 3)).toBeUndefined();
    expect(dragKindOf(s)).toBe("start");
    expect(up(s, 3)).toBe(s); // the dropped scrub finger lifting changes nothing
  });

  it("scrubs inside the kept part and resets the trim flag on a fresh gesture", () => {
    expect(moveHold({ which: "scrub", off: 0 }, 0.05, { start: 2, end: 8 }, D, GAP)).toEqual({ trim: null, at: 2 });
    expect(moveHold({ which: "scrub", off: 0 }, 0.5, { start: 2, end: 8 }, D, GAP).at).toBe(5);
    const after = up(down(NO_HOLDS, 1, "start"), 1);
    expect(after.trimmed).toBe(true);
    expect(down(after, 2, "scrub").trimmed).toBe(false);
  });

  it("treats up, cancel and lost capture alike, and twice is harmless", () => {
    const s = down(NO_HOLDS, 1, "start");
    const once = up(s, 1);
    expect(up(once, 1)).toBe(once);
    expect(up(NO_HOLDS, 9)).toBe(NO_HOLDS);
  });
});
