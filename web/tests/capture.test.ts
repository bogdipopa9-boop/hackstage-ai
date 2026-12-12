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
import { afterEach, beforeEach, vi } from "vitest";
import { cropper, MAX_FAILED_DRAWS, RAF_MIN_GAP_MS, startCanvasPreview } from "@/lib/client/capture-canvas";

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

describe("camera canvas (one canvas: preview and recording)", () => {
  type Cb = (now: number) => void;

  /** A camera <video>, a canvas whose 2D context logs drawImage, the page's visibility, rAF, and a fake clock. */
  function setup({ vfc = true, width = 1080, height = 1920 } = {}) {
    const videoListeners = new Map<string, Set<() => void>>();
    const docListeners = new Map<string, Set<() => void>>();
    const frameCbs = new Map<number, Cb>();
    const rafCbs = new Map<number, Cb>();
    let nextId = 1;
    const cameraTrack = { readyState: "live", muted: false };
    const video = {
      readyState: 4,
      videoWidth: width,
      videoHeight: height,
      srcObject: { getVideoTracks: () => [cameraTrack] },
      requestVideoFrameCallback: vfc
        ? (cb: Cb) => {
            frameCbs.set(nextId, cb);
            return nextId++;
          }
        : undefined,
      cancelVideoFrameCallback: (id: number) => frameCbs.delete(id),
      addEventListener: (t: string, f: () => void) => videoListeners.set(t, (videoListeners.get(t) ?? new Set()).add(f)),
      removeEventListener: (t: string, f: () => void) => videoListeners.get(t)?.delete(f),
    };
    /** drawImage's source rectangle and destination size, per draw. */
    const draws: number[][] = [];
    let failDraws = false;
    const ctx = {
      drawImage: (_v: unknown, ...a: number[]) => {
        if (failDraws) throw new DOMException("bad", "InvalidStateError");
        draws.push(a);
      },
    };
    const capTrack = { stop: vi.fn() };
    const canvas = {
      width: 300,
      height: 150,
      style: { transform: "" },
      getContext: vi.fn(() => ctx),
      captureStream: vi.fn((): unknown => ({ getVideoTracks: () => [capTrack] })),
    };
    const doc = {
      hidden: false,
      addEventListener: (t: string, f: () => void) => docListeners.set(t, (docListeners.get(t) ?? new Set()).add(f)),
      removeEventListener: (t: string, f: () => void) => docListeners.get(t)?.delete(f),
    };
    vi.stubGlobal("document", doc);
    vi.stubGlobal("requestAnimationFrame", (cb: Cb) => {
      rafCbs.set(nextId, cb);
      return nextId++;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => rafCbs.delete(id));

    const flags = { frozen: false, mirrored: false };
    const onFail = vi.fn();
    const start = () =>
      startCanvasPreview(video as unknown as HTMLVideoElement, canvas as unknown as HTMLCanvasElement, {
        isFrozen: () => flags.frozen,
        isMirrored: () => flags.mirrored,
        onFail,
      })!;

    /** The camera delivers a frame (some ms later): pending frame callbacks run. */
    const frame = (ms = 33) => {
      vi.advanceTimersByTime(ms);
      const cbs = [...frameCbs.values()];
      frameCbs.clear();
      for (const cb of cbs) cb(performance.now());
    };
    /** The screen refreshes (some ms later): pending animation frame callbacks run. */
    const animationFrame = (ms = 1000 / 60) => {
      vi.advanceTimersByTime(ms);
      const cbs = [...rafCbs.values()];
      rafCbs.clear();
      for (const cb of cbs) cb(performance.now());
    };
    const emit = (map: Map<string, Set<() => void>>, type: string) => map.get(type)?.forEach((f) => f());
    const setHidden = (hidden: boolean) => {
      doc.hidden = hidden;
      emit(docListeners, "visibilitychange");
    };
    const lastDraw = () => draws[draws.length - 1];

    return {
      video, canvas, cameraTrack, capTrack, draws, flags, onFail, frameCbs, rafCbs, docListeners, videoListeners,
      start, frame, animationFrame, setHidden, lastDraw,
      loaded: () => emit(videoListeners, "loadeddata"),
      failDraws: (on: boolean) => {
        failDraws = on;
      },
    };
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("draws once per camera frame, into a canvas the camera's size, cover fit", () => {
    const f = setup();
    f.start();
    expect(f.draws).toHaveLength(1); // the frame already there
    expect(f.canvas.width).toBe(1080);
    expect(f.canvas.height).toBe(1920);
    expect(f.lastDraw()).toEqual([0, 0, 1080, 1920, 0, 0, 1080, 1920]);
    f.frame();
    f.frame();
    expect(f.draws).toHaveLength(3);
    expect(f.frameCbs.size).toBe(1); // always exactly one request pending
    vi.advanceTimersByTime(300); // no new camera frame: nothing drawn, no rAF
    expect(f.draws).toHaveLength(3);
    expect(f.rafCbs.size).toBe(0);
  });

  it("caps the canvas at 1920 on the long edge", () => {
    const f = setup({ width: 2160, height: 3840 });
    f.start();
    expect([f.canvas.width, f.canvas.height]).toEqual([1080, 1920]);
    expect(f.lastDraw()).toEqual([0, 0, 2160, 3840, 0, 0, 1080, 1920]);
  });

  it("mirrors the front camera with CSS only, from the first frame drawn from it", () => {
    const f = setup();
    f.start();
    expect(f.canvas.style.transform).toBe("");
    // Flip to the front camera: frames are held while it switches, and the held frame is not mirrored.
    f.flags.frozen = true;
    f.flags.mirrored = true;
    f.frame();
    vi.advanceTimersByTime(2000);
    expect(f.draws).toHaveLength(1);
    expect(f.canvas.style.transform).toBe("");
    expect(f.rafCbs.size).toBe(0); // holding a frame is not a stall
    f.flags.frozen = false;
    f.frame();
    expect(f.draws).toHaveLength(2);
    expect(f.canvas.style.transform).toBe("scaleX(-1)");
    // The bitmap itself is the plain camera picture (recordings are never mirrored).
    expect(f.lastDraw()).toEqual([0, 0, 1080, 1920, 0, 0, 1080, 1920]);
  });

  it("a recording captures the same canvas at 30 fps, at its zoom, with the size fixed until it stops", () => {
    const f = setup();
    const preview = f.start();
    let zoom = 2;
    const feed = preview.capture(() => zoom)!;
    expect(feed.track).toBe(f.capTrack);
    expect(f.canvas.captureStream).toHaveBeenCalledWith(30);
    expect(f.lastDraw()).toEqual([270, 480, 540, 960, 0, 0, 1080, 1920]); // drawn at once, zoomed
    zoom = 1;
    f.frame();
    expect(f.lastDraw()).toEqual([0, 0, 1080, 1920, 0, 0, 1080, 1920]);
    // Flip to a camera with another frame size mid-recording: the canvas keeps its size and cover-fits it.
    f.video.videoWidth = 1920;
    f.video.videoHeight = 1080;
    f.frame();
    expect([f.canvas.width, f.canvas.height]).toEqual([1080, 1920]);
    const c = coverCrop(1920, 1080, 1080, 1920, 1);
    expect(f.lastDraw()).toEqual([c.sx, c.sy, c.sw, c.sh, 0, 0, 1080, 1920]);
    expect(f.capTrack.stop).not.toHaveBeenCalled();
    feed.stop();
    feed.stop();
    expect(f.capTrack.stop).toHaveBeenCalledTimes(1);
    // Recording over: the canvas follows the camera again, at 1x.
    zoom = 3;
    f.frame();
    expect([f.canvas.width, f.canvas.height]).toEqual([1920, 1080]);
    expect(f.lastDraw()).toEqual([0, 0, 1920, 1080, 0, 0, 1920, 1080]);
  });

  it("stopping the preview leaves a running recording's track to the recorder", () => {
    const f = setup();
    const preview = f.start();
    const feed = preview.capture(() => 1)!;
    preview.stop();
    expect(f.capTrack.stop).not.toHaveBeenCalled();
    expect(preview.capture(() => 1)).toBeNull();
    feed.stop();
    expect(f.capTrack.stop).toHaveBeenCalledTimes(1);
  });

  it("a recording that starts before the first camera frame is portrait 1080p", () => {
    const f = setup();
    f.video.readyState = 0;
    const preview = f.start();
    expect(f.draws).toHaveLength(0);
    expect(preview.capture(() => 1)).not.toBeNull();
    expect([f.canvas.width, f.canvas.height]).toEqual([1080, 1920]);
  });

  it("a recording that starts right after a flip takes the new camera's size", () => {
    const f = setup();
    const preview = f.start();
    f.video.videoWidth = 720; // switched, no frame drawn from it yet
    f.video.videoHeight = 1280;
    expect(preview.capture(() => 1)).not.toBeNull();
    expect([f.canvas.width, f.canvas.height]).toEqual([720, 1280]);
  });

  it("returns no track when the canvas can't be captured, and keeps following the camera", () => {
    const f = setup();
    const preview = f.start();
    f.canvas.captureStream.mockImplementation(() => {
      throw new Error("no capture");
    });
    expect(preview.capture(() => 4)).toBeNull();
    f.video.videoWidth = 720;
    f.video.videoHeight = 1280;
    f.frame();
    expect([f.canvas.width, f.canvas.height]).toEqual([720, 1280]);
    expect(f.lastDraw()).toEqual([0, 0, 720, 1280, 0, 0, 720, 1280]);
  });

  it("draws on rAF, about 30 times a second, while frame callbacks are quiet, and returns to them", () => {
    const f = setup();
    f.start();
    vi.advanceTimersByTime(500); // camera runs, but no frame callback came
    expect(f.rafCbs.size).toBe(1);
    expect(f.frameCbs.size).toBe(1); // asked again too
    const before = f.draws.length;
    for (let i = 0; i < 60; i++) f.animationFrame(); // one second at 60 Hz
    expect(f.draws.length - before).toBeGreaterThanOrEqual(28);
    expect(f.draws.length - before).toBeLessThanOrEqual(31);
    expect(RAF_MIN_GAP_MS).toBeLessThan(1000 / 30);
    f.frame(5);
    expect(f.rafCbs.size).toBe(0);
    const n = f.draws.length;
    f.animationFrame();
    f.frame();
    expect(f.draws.length).toBe(n + 1);
  });

  it("doesn't spin on rAF while the camera is interrupted", () => {
    const f = setup();
    f.start();
    f.cameraTrack.muted = true;
    vi.advanceTimersByTime(3000);
    expect(f.rafCbs.size).toBe(0);
    f.cameraTrack.muted = false;
    f.frame();
    expect(f.draws).toHaveLength(2);
  });

  it("uses rAF where requestVideoFrameCallback is missing", () => {
    const f = setup({ vfc: false });
    f.start();
    expect(f.rafCbs.size).toBe(1);
    for (let i = 0; i < 6; i++) f.animationFrame();
    expect(f.draws).toHaveLength(4); // the first frame + every other refresh
  });

  it("asks for frame callbacks afresh when the video gets a new source", () => {
    const f = setup();
    f.start();
    const [first] = f.frameCbs.keys();
    f.loaded();
    expect(f.frameCbs.size).toBe(1);
    expect([...f.frameCbs.keys()][0]).not.toBe(first);
  });

  it("pauses while the page is hidden", () => {
    const f = setup();
    f.start();
    f.setHidden(true);
    expect(f.frameCbs.size).toBe(0);
    vi.advanceTimersByTime(3000);
    expect(f.rafCbs.size).toBe(0);
    expect(f.draws).toHaveLength(1);
    f.setHidden(false);
    expect(f.draws).toHaveLength(2); // the current frame at once
    f.frame();
    expect(f.draws).toHaveLength(3);
  });

  it("stop() ends the loop and its listeners", () => {
    const f = setup();
    const preview = f.start();
    preview.stop();
    expect(f.frameCbs.size).toBe(0);
    expect(f.docListeners.get("visibilitychange")?.size).toBe(0);
    expect(f.videoListeners.get("loadeddata")?.size).toBe(0);
    vi.advanceTimersByTime(3000);
    f.setHidden(false);
    expect(f.rafCbs.size).toBe(0);
    expect(f.draws).toHaveLength(1);
  });

  it("reports once when drawing keeps failing", () => {
    const f = setup();
    f.start();
    f.failDraws(true);
    for (let i = 0; i < MAX_FAILED_DRAWS - 1; i++) f.frame();
    expect(f.onFail).not.toHaveBeenCalled();
    for (let i = 0; i < 5; i++) f.frame();
    expect(f.onFail).toHaveBeenCalledTimes(1);
  });

  it("keeps the crop rectangle until an input changes (no allocation per frame)", () => {
    const crop = cropper();
    const a = crop(1080, 1920, 1080, 1920, 1);
    expect(crop(1080, 1920, 1080, 1920, 1)).toBe(a);
    const b = crop(1080, 1920, 1080, 1920, 2);
    expect(b).not.toBe(a);
    expect(b).toEqual(coverCrop(1080, 1920, 1080, 1920, 2));
    expect(crop(720, 1280, 1080, 1920, 2)).toEqual(coverCrop(720, 1280, 1080, 1920, 2));
  });
});
