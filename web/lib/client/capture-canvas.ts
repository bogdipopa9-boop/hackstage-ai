import { coverCrop, frameSize } from "./capture-gestures";

// One canvas is both what the fan sees and what a recording captures. The camera <video> (kept rendered but
// see-through) is drawn into it on every camera frame: cover fit, the zoom as a centre crop, never mirrored in the
// bitmap (the front camera is mirrored with CSS only, so clips are never mirrored). A recording takes
// canvas.captureStream() from that same canvas: the clip survives a camera flip (the canvas track never ends; it
// holds the last frame meanwhile) and the zoom is in the file. Safari's own camera layer is never what the fan
// looks at: on iPhone it was seen painting the camera small in the middle of the screen as soon as a recording
// started (Razvan, 12 Dec). Browsers without canvas.captureStream still preview through the canvas but record the
// raw camera track.

const FPS = 30;
/** Canvas size if a recording starts before the camera has delivered a frame (portrait 1080p). */
const FALLBACK_SIZE = { width: 1080, height: 1920 };
/** No drawn frame for this long while the camera runs: requestVideoFrameCallback went quiet, draw on rAF. */
const STALL_MS = 400;
/** On rAF (60 Hz or more) draw at most once per camera frame interval, with some slack for timing jitter. */
export const RAF_MIN_GAP_MS = 1000 / FPS - 4;
/** This many failed draws in a row (drawImage throwing): this canvas can't show the camera. */
export const MAX_FAILED_DRAWS = 30;

/**
 * Opaque (cheaper to composite, nothing shows through, starts black). Not `desynchronized`: Safari ignores it,
 * and Chrome's low-latency path buys nothing for a 30 fps camera on a canvas that is CSS-transformed and captured.
 */
const CONTEXT_OPTIONS: CanvasRenderingContext2DSettings = { alpha: false };

let canvasCapture: boolean | undefined;

/** The capability flag, decided once per page. */
export function canRecordCanvas(): boolean {
  canvasCapture ??=
    typeof HTMLCanvasElement !== "undefined" && typeof HTMLCanvasElement.prototype.captureStream === "function";
  return canvasCapture;
}

/** The canvas's 2D context, with the options every caller must agree on (the first call fixes them). */
export function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  try {
    return canvas.getContext("2d", CONTEXT_OPTIONS);
  } catch {
    return null;
  }
}

const hasFrame = (v: HTMLVideoElement) => v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0;

/** The video plays a camera track that delivers frames (not ended, not interrupted). */
function cameraLive(v: HTMLVideoElement): boolean {
  const stream = v.srcObject as MediaStream | null;
  const track = stream && typeof stream.getVideoTracks === "function" ? stream.getVideoTracks()[0] : undefined;
  return !!track && track.readyState === "live" && !track.muted;
}

/** Resolves once the video shows a camera frame (or after `timeoutMs`, so a stuck camera can't block a press). */
export function waitForFrame(video: HTMLVideoElement | null, timeoutMs = 1500): Promise<void> {
  if (!video || hasFrame(video)) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      video.removeEventListener("loadeddata", done);
      video.removeEventListener("resize", done);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    video.addEventListener("loadeddata", done);
    video.addEventListener("resize", done);
  });
}

export type Crop = { sx: number; sy: number; sw: number; sh: number };

/**
 * coverCrop with its last answer kept: the same rectangle object until one of the inputs changes, so the draw
 * loop doesn't allocate once per frame.
 */
export function cropper(): (srcW: number, srcH: number, dstW: number, dstH: number, zoom: number) => Crop {
  let sW = Number.NaN;
  let sH = Number.NaN;
  let dW = Number.NaN;
  let dH = Number.NaN;
  let z = Number.NaN;
  let crop: Crop = { sx: 0, sy: 0, sw: 0, sh: 0 };
  return (srcW, srcH, dstW, dstH, zoom) => {
    if (srcW !== sW || srcH !== sH || dstW !== dW || dstH !== dH || zoom !== z) {
      sW = srcW;
      sH = srcH;
      dW = dstW;
      dH = dstH;
      z = zoom;
      crop = coverCrop(srcW, srcH, dstW, dstH, zoom);
    }
    return crop;
  };
}

/** One recording's hold on the canvas: its zoom is drawn, and the canvas size can't change while it lasts. */
type Capture = { getZoom: () => number };
/** Per canvas, so it outlives a restarted preview (camera re-opened mid-recording). */
type CanvasState = { captures: Capture[]; sized: boolean };
const canvasStates = new WeakMap<HTMLCanvasElement, CanvasState>();

function stateOf(canvas: HTMLCanvasElement): CanvasState {
  let state = canvasStates.get(canvas);
  if (!state) {
    state = { captures: [], sized: false };
    canvasStates.set(canvas, state);
  }
  return state;
}

/** A recording's video track from the canvas; `stop()` ends it (call it once the recorder has stopped). */
export type CanvasFeed = { track: MediaStreamTrack; stop: () => void };

export type CanvasPreview = {
  /**
   * Starts recording the canvas: draws the current frame, fixes the canvas size (a live capture must not change
   * size; resizing also clears the bitmap) and draws at `getZoom()` until the feed is stopped. Returns the
   * canvas's video track, or null if the canvas can't be captured.
   */
  capture: (getZoom: () => number) => CanvasFeed | null;
  /** Stops drawing; the canvas keeps its last frame. A running capture keeps its track (the recorder owns it). */
  stop: () => void;
};

/**
 * Draws `video` into `canvas` on every new camera frame until `stop()`: requestVideoFrameCallback, or rAF at most
 * ~30 times a second where that is missing or goes quiet. Draws nothing while `isFrozen()` (camera switching) or
 * without a frame, so the canvas holds the last good frame. Pauses while the page is hidden. Idle, the canvas takes
 * the camera's frame size (long edge capped at 1920, even sides); while a capture runs that size is fixed and other
 * camera sizes are cover-fitted. `isMirrored()` (front camera) is applied as a CSS scaleX(-1) on the canvas in the
 * same task as the first frame it applies to, so a frozen back-camera frame never flips. `onFail` is called once if
 * drawing keeps throwing. Null if the canvas has no 2D context.
 */
export function startCanvasPreview(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  {
    isFrozen,
    isMirrored,
    onFail,
  }: { isFrozen: () => boolean; isMirrored: () => boolean; onFail?: () => void },
): CanvasPreview | null {
  const ctx = context2d(canvas);
  if (!ctx) return null;
  const state = stateOf(canvas);
  const crop = cropper();
  // frameSize of the last camera size seen (recomputed only when the camera's frame size changes).
  let camW = 0;
  let camH = 0;
  let target: { width: number; height: number } | null = null;
  let mirrored: boolean | null = null;
  let failures = 0;

  const resize = (width: number, height: number) => {
    // Clears the bitmap (opaque black, alpha is off): callers draw right after, in the same task.
    canvas.width = width;
    canvas.height = height;
    state.sized = true;
  };

  const draw = (): boolean => {
    if (isFrozen() || !hasFrame(video)) return false;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (vw !== camW || vh !== camH) {
      camW = vw;
      camH = vh;
      target = frameSize(vw, vh);
    }
    if (target && (!state.sized || !state.captures.length)) {
      if (canvas.width !== target.width || canvas.height !== target.height) resize(target.width, target.height);
      else state.sized = true;
    }
    const w = canvas.width;
    const h = canvas.height;
    const capture = state.captures[state.captures.length - 1];
    const r = crop(vw, vh, w, h, capture ? capture.getZoom() : 1);
    try {
      ctx.drawImage(video, r.sx, r.sy, r.sw, r.sh, 0, 0, w, h);
    } catch {
      if (++failures === MAX_FAILED_DRAWS) onFail?.();
      return false;
    }
    failures = 0;
    const m = isMirrored();
    if (m !== mirrored) {
      mirrored = m;
      canvas.style.transform = m ? "scaleX(-1)" : "";
    }
    return true;
  };

  // --- The loop. One draw per camera frame where requestVideoFrameCallback exists, else rAF. ---
  const hasVfc = typeof video.requestVideoFrameCallback === "function";
  let stopped = false;
  let paused = true;
  let vfc = 0;
  let vfcArmed = false;
  let raf = 0;
  /** Drawing on rAF: always without requestVideoFrameCallback, else only while frame callbacks are quiet. */
  let onRaf = !hasVfc;
  let lastDraw = performance.now();
  let watchdog: ReturnType<typeof setInterval> | undefined;

  const armVfc = () => {
    if (!hasVfc || vfcArmed) return;
    vfcArmed = true;
    vfc = video.requestVideoFrameCallback(onVideoFrame);
  };
  const disarmVfc = () => {
    if (!vfcArmed) return;
    vfcArmed = false;
    video.cancelVideoFrameCallback(vfc);
  };
  const armRaf = () => {
    if (!raf) raf = requestAnimationFrame(onAnimationFrame);
  };
  const disarmRaf = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  function onVideoFrame() {
    vfcArmed = false;
    if (stopped || paused) return;
    if (onRaf) {
      // Frame callbacks are back: stop drawing on rAF.
      onRaf = false;
      disarmRaf();
    }
    if (draw()) lastDraw = performance.now();
    armVfc();
  }

  function onAnimationFrame(now: number) {
    raf = 0;
    if (stopped || paused || !onRaf) return;
    if (now - lastDraw >= RAF_MIN_GAP_MS && draw()) lastDraw = now;
    armRaf();
  }

  const check = () => {
    if (stopped || paused || !hasVfc) return;
    const now = performance.now();
    if (isFrozen() || !hasFrame(video) || !cameraLive(video)) {
      // Nothing new to draw (switching, no camera, camera interrupted): don't spin on rAF; a frame callback
      // (still armed) wakes the loop when frames come back.
      lastDraw = now;
      if (onRaf) {
        onRaf = false;
        disarmRaf();
      }
      return;
    }
    if (onRaf || now - lastDraw < STALL_MS) return;
    // Frame callbacks went quiet while the camera runs (one can get lost when the video's source changes): ask
    // again with a fresh request, and draw on rAF until one arrives.
    disarmVfc();
    armVfc();
    onRaf = true;
    armRaf();
  };

  const pause = () => {
    if (paused) return;
    paused = true;
    disarmVfc();
    disarmRaf();
    clearInterval(watchdog);
    watchdog = undefined;
  };

  const resume = () => {
    if (!paused || stopped) return;
    paused = false;
    onRaf = !hasVfc;
    draw();
    lastDraw = performance.now();
    if (hasVfc) {
      armVfc();
      watchdog = setInterval(check, STALL_MS / 2);
    } else {
      armRaf();
    }
  };

  // A new source (camera flip, camera re-opened): ask for frame callbacks afresh on the new one.
  const onLoaded = () => {
    if (stopped || paused) return;
    disarmVfc();
    armVfc();
  };

  const onVisibility = () => (document.hidden ? pause() : resume());

  document.addEventListener("visibilitychange", onVisibility);
  video.addEventListener("loadeddata", onLoaded);
  if (!document.hidden) resume();

  const stop = () => {
    if (stopped) return;
    pause();
    stopped = true;
    document.removeEventListener("visibilitychange", onVisibility);
    video.removeEventListener("loadeddata", onLoaded);
  };

  const capture = (getZoom: () => number): CanvasFeed | null => {
    if (stopped) return null;
    // Size the canvas to the camera now (unless another recording still holds it), then hold that size and draw
    // the current frame at this recording's zoom, so the track never starts empty.
    draw();
    if (!state.sized) resize(FALLBACK_SIZE.width, FALLBACK_SIZE.height);
    const hold: Capture = { getZoom };
    state.captures.push(hold);
    const release = () => {
      const i = state.captures.indexOf(hold);
      if (i >= 0) state.captures.splice(i, 1);
    };
    draw();
    let track: MediaStreamTrack | undefined;
    try {
      track = canvas.captureStream(FPS).getVideoTracks()[0];
    } catch {
      track = undefined;
    }
    if (!track) {
      release();
      return null;
    }
    const t = track;
    let ended = false;
    return {
      track: t,
      stop: () => {
        if (ended) return;
        ended = true;
        t.stop();
        release();
      },
    };
  };

  return { capture, stop };
}
