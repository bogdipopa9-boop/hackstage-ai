import { describe, expect, it } from "vitest";
import {
  asTap,
  AXIS_DEAD_PX,
  coverCrop,
  DOUBLE_TAP_MS,
  dragAxis,
  frameSize,
  isDoubleTap,
  LOCK_SLIDE_PX,
  LOCK_TRACK,
  lockKnobX,
  lockSlideProgress,
  MAX_ZOOM,
  PX_PER_DOUBLING,
  TAP_MAX_MS,
  zoomDragMove,
  zoomDragStart,
  zoomLabel,
  ZOOM_DEAD_PX,
  type Tap,
} from "@/lib/client/capture-gestures";
import { CAMERA_CONSTRAINTS } from "@/lib/client/camera";

describe("record button drag axis", () => {
  it("picks no axis inside the dead zone", () => {
    expect(AXIS_DEAD_PX).toBe(ZOOM_DEAD_PX);
    expect(dragAxis(null, 0, 0)).toBeNull();
    expect(dragAxis(null, -8, 8)).toBeNull(); // 11.3 px
    expect(dragAxis(null, -(AXIS_DEAD_PX - 1), 0)).toBeNull();
    expect(dragAxis(null, Number.NaN, 0)).toBeNull();
  });

  it("is x for a mostly horizontal drag and y for a mostly vertical one, y on an exact diagonal", () => {
    expect(dragAxis(null, AXIS_DEAD_PX, 0)).toBe("x");
    expect(dragAxis(null, -14, 3)).toBe("x"); // leftward is horizontal too (it just does nothing)
    expect(dragAxis(null, -12, -9)).toBe("x");
    expect(dragAxis(null, 3, -14)).toBe("y");
    expect(dragAxis(null, -9, 12)).toBe("y");
    expect(dragAxis(null, -10, -10)).toBe("y");
  });

  it("keeps the axis it picked until the finger lifts", () => {
    // Starts right (x), then swings up a lot: still x, so it never zooms.
    let axis = dragAxis(null, 15, 2);
    axis = dragAxis(axis, 20, -200);
    expect(axis).toBe("x");
    // Starts up (y), then swings far right: still y, so it never locks.
    axis = dragAxis(null, 1, -15);
    axis = dragAxis(axis, 300, -20);
    expect(axis).toBe("y");
    // Coming back inside the dead zone doesn't undo it either.
    expect(dragAxis("x", 0, 0)).toBe("x");
  });
});

describe("slide right to lock", () => {
  it("fills from the dead zone edge to LOCK_SLIDE_PX (70-90 px) of rightward travel", () => {
    expect(LOCK_SLIDE_PX).toBeGreaterThanOrEqual(70);
    expect(LOCK_SLIDE_PX).toBeLessThanOrEqual(90);
    expect(lockSlideProgress(0)).toBe(0);
    expect(lockSlideProgress(AXIS_DEAD_PX)).toBe(0);
    expect(lockSlideProgress((AXIS_DEAD_PX + LOCK_SLIDE_PX) / 2)).toBeCloseTo(0.5);
    expect(lockSlideProgress(LOCK_SLIDE_PX - 1)).toBeLessThan(1);
    expect(lockSlideProgress(LOCK_SLIDE_PX)).toBe(1);
    expect(lockSlideProgress(500)).toBe(1);
  });

  it("ignores leftward travel and bad input", () => {
    expect(lockSlideProgress(-40)).toBe(0);
    expect(lockSlideProgress(-500)).toBe(0);
    expect(lockSlideProgress(Number.NaN)).toBe(0);
  });

  it("follows the finger both ways: up going right, back down coming back", () => {
    const out = Array.from({ length: 30 }, (_, i) => i * 4);
    const ps = out.map(lockSlideProgress);
    for (let i = 1; i < ps.length; i++) expect(ps[i]).toBeGreaterThanOrEqual(ps[i - 1]);
    expect(lockSlideProgress(60)).toBeLessThan(lockSlideProgress(70)); // slid back from 70 to 60: less full
  });
});

describe("slide-to-lock track", () => {
  const { start, height, targetX, targetSize } = LOCK_TRACK;
  /** 92 px record button, scaled 1.1x while recording. */
  const buttonRadius = (92 * 1.1) / 2;

  it("starts clear of the recording button and fits a 320 px wide phone (row centred)", () => {
    expect(start).toBeGreaterThan(buttonRadius);
    expect(targetX + targetSize / 2).toBeLessThanOrEqual(320 / 2 - 12);
    // Room for the chevrons between the track's start and the lock target.
    expect(targetX - targetSize / 2 - start).toBeGreaterThanOrEqual(36);
    expect(targetSize).toBeGreaterThanOrEqual(44); // tap target for a second finger
    expect(height).toBeLessThanOrEqual(targetSize);
  });

  it("moves the knob from the track's left end to the lock target, ahead of a centred finger", () => {
    expect(lockKnobX(0)).toBe(start + height / 2);
    expect(lockKnobX(1)).toBe(targetX);
    expect(lockKnobX(-1)).toBe(lockKnobX(0));
    expect(lockKnobX(2)).toBe(targetX);
    expect(lockKnobX(Number.NaN)).toBe(lockKnobX(0));
    for (let dx = AXIS_DEAD_PX; dx <= LOCK_SLIDE_PX; dx += 4) {
      expect(lockKnobX(lockSlideProgress(dx))).toBeGreaterThan(dx);
    }
  });
});

describe("zoom by vertical drag", () => {
  /** Drags from y=500 through the given ys, returns the zoom after each move. */
  const drag = (startZoom: number, ...ys: number[]) => {
    let d = zoomDragStart(500, startZoom);
    return ys.map((y) => {
      const r = zoomDragMove(d, y);
      d = r.drag;
      return r.zoom;
    });
  };

  it("ignores jitter inside the dead zone", () => {
    expect(drag(1, 495, 505, 500 - ZOOM_DEAD_PX + 1)).toEqual([1, 1, 1]);
  });

  it("zooms in going up and out going down, exponentially, without a jump past the dead zone", () => {
    const up = 500 - ZOOM_DEAD_PX;
    const [edge, oneStep, twoSteps] = drag(1, up, up - PX_PER_DOUBLING, up - 2 * PX_PER_DOUBLING);
    expect(edge).toBe(1);
    expect(oneStep).toBeCloseTo(2);
    expect(twoSteps).toBeCloseTo(4);
    const [half] = drag(4, 500 + ZOOM_DEAD_PX + PX_PER_DOUBLING);
    expect(half).toBeCloseTo(2);
  });

  it("stays between 1x and 6x and zooms back out at once after overshooting", () => {
    expect(drag(1, 900)).toEqual([1]);
    const [max, further, back] = drag(1, -400, -800, -800 + PX_PER_DOUBLING);
    expect(max).toBe(MAX_ZOOM);
    expect(further).toBe(MAX_ZOOM);
    expect(back).toBeCloseTo(MAX_ZOOM / 2);
  });

  it("reaches 6x within about 400 px from 1x", () => {
    const [z] = drag(1, 500 - 400);
    expect(z).toBe(MAX_ZOOM);
  });

  it("labels the level only when it is not 1x", () => {
    expect(zoomLabel(1)).toBeNull();
    expect(zoomLabel(1.04)).toBeNull();
    expect(zoomLabel(2.43)).toBe("2.4x");
    expect(zoomLabel(6)).toBe("6.0x");
    expect(zoomLabel(9)).toBe("6.0x");
    expect(zoomLabel(Number.NaN)).toBeNull();
  });
});

describe("double tap", () => {
  const tap = (x: number, y: number, downT: number, upT = downT + 80): Tap => ({ x, y, downT, upT });

  it("counts a press as a tap only if it barely moved and was short", () => {
    const press = { x: 10, y: 10, downT: 1000 };
    expect(asTap(press, 1080, 4)).toEqual({ x: 10, y: 10, downT: 1000, upT: 1080 });
    expect(asTap(press, 1080, 11)).toBeNull();
    expect(asTap(press, 1000 + TAP_MAX_MS + 1, 0)).toBeNull();
  });

  it("needs two taps within 300 ms and 40 px", () => {
    const first = tap(100, 100, 0);
    expect(isDoubleTap(null, first)).toBe(false);
    expect(isDoubleTap(first, tap(120, 110, 80 + 150))).toBe(true);
    expect(isDoubleTap(first, tap(100, 100, 80 + DOUBLE_TAP_MS))).toBe(true);
    expect(isDoubleTap(first, tap(100, 100, 80 + DOUBLE_TAP_MS + 1))).toBe(false);
    expect(isDoubleTap(first, tap(141, 100, 200))).toBe(false);
    expect(isDoubleTap(first, tap(100, 100, 50))).toBe(false); // second finger down before the first lifted
  });
});

describe("recorded frame", () => {
  it("keeps the camera size, long edge capped at 1920, even sides", () => {
    expect(frameSize(1080, 1920)).toEqual({ width: 1080, height: 1920 });
    expect(frameSize(3840, 2160)).toEqual({ width: 1920, height: 1080 });
    expect(frameSize(2160, 3840)).toEqual({ width: 1080, height: 1920 });
    expect(frameSize(641, 479)).toEqual({ width: 642, height: 480 });
    expect(frameSize(0, 1080)).toBeNull();
    expect(frameSize(Number.NaN, 1080)).toBeNull();
  });

  it("draws the whole frame at 1x when the aspect matches", () => {
    expect(coverCrop(1080, 1920, 1080, 1920, 1)).toEqual({ sx: 0, sy: 0, sw: 1080, sh: 1920 });
  });

  it("cover-fits another aspect (a flipped camera) by cropping the sides", () => {
    const r = coverCrop(1920, 1080, 1080, 1920, 1);
    expect(r.sh).toBeCloseTo(1080);
    expect(r.sw).toBeCloseTo(607.5);
    expect(r.sx).toBeCloseTo((1920 - 607.5) / 2);
    expect(r.sy).toBeCloseTo(0);
  });

  it("crops the centre by the zoom factor", () => {
    const r = coverCrop(1080, 1920, 1080, 1920, 2);
    expect(r).toEqual({ sx: 270, sy: 480, sw: 540, sh: 960 });
    expect(coverCrop(1080, 1920, 1080, 1920, 50).sw).toBeCloseTo(1080 / MAX_ZOOM);
    expect(coverCrop(1080, 1920, 1080, 1920, 0.2).sw).toBe(1080);
  });

  it("scales a smaller camera frame up to the canvas", () => {
    const r = coverCrop(720, 1280, 1080, 1920, 1);
    expect(r).toEqual({ sx: 0, sy: 0, sw: 720, sh: 1280 });
  });
});

describe("camera constraints", () => {
  it("asks for video and audio together (one prompt) at most 1080p", () => {
    const c = CAMERA_CONSTRAINTS("environment");
    expect(c.audio).toBe(true);
    expect(c.video).toMatchObject({ facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } });
  });
});
