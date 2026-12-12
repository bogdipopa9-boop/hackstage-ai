import { coverCrop, frameSize } from "./capture-gestures";

// Recording through a canvas: the preview <video> is drawn into a canvas every camera frame and the canvas
// is recorded. That makes the clip survive a camera flip (the canvas track never ends) and puts the zoom
// into the file. Browsers without canvas.captureStream record the raw camera track instead.

const FPS = 30;
/** Used only if the camera has no frame yet when recording starts (portrait 1080p). */
const FALLBACK_SIZE = { width: 1080, height: 1920 };
/** No drawn frame for this long while the video plays: requestVideoFrameCallback went quiet, use rAF. */
const STALL_MS = 400;

let canvasCapture: boolean | undefined;

/** The capability flag, decided once per page. */
export function canRecordCanvas(): boolean {
  canvasCapture ??=
    typeof HTMLCanvasElement !== "undefined" && typeof HTMLCanvasElement.prototype.captureStream === "function";
  return canvasCapture;
}

const hasFrame = (v: HTMLVideoElement) => v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0;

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

export type CanvasFeed = { track: MediaStreamTrack; stop: () => void };

/**
 * Starts drawing `video` into a new canvas (frame size fixed now, cover fit, centre crop by `getZoom()`, never
 * mirrored) and returns the canvas's video track. Draws nothing while `isFrozen()` (camera switching), so the
 * clip holds the last good frame instead of a black one. Null if the canvas can't be captured.
 */
export function startCanvasFeed(
  video: HTMLVideoElement,
  getZoom: () => number,
  isFrozen: () => boolean,
): CanvasFeed | null {
  const size = frameSize(video.videoWidth, video.videoHeight) ?? FALLBACK_SIZE;
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return null;
  // Attached but invisible: iOS Safari records a canvas most reliably when it is in the document.
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    left: "0",
    top: "0",
    width: "1px",
    height: "1px",
    opacity: "0",
    pointerEvents: "none",
  });
  document.body.appendChild(canvas);

  const draw = (): boolean => {
    if (isFrozen() || !hasFrame(video)) return false;
    const r = coverCrop(video.videoWidth, video.videoHeight, canvas.width, canvas.height, getZoom());
    ctx.drawImage(video, r.sx, r.sy, r.sw, r.sh, 0, 0, canvas.width, canvas.height);
    return true;
  };

  // One frame before captureStream, so the track never starts empty.
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  draw();

  let stream: MediaStream | null = null;
  try {
    stream = canvas.captureStream(FPS);
  } catch {
    stream = null;
  }
  const track = stream?.getVideoTracks()[0];
  if (!track) {
    canvas.remove();
    return null;
  }

  // One draw per camera frame where requestVideoFrameCallback exists (no doubled or skipped frames), else rAF.
  let useVfc = typeof video.requestVideoFrameCallback === "function";
  let stopped = false;
  let vfc = 0;
  let raf = 0;
  let lastDraw = performance.now();

  const onFrame = () => {
    if (stopped) return;
    if (draw()) lastDraw = performance.now();
    arm();
  };
  const arm = () => {
    if (useVfc) vfc = video.requestVideoFrameCallback(onFrame);
    else raf = requestAnimationFrame(onFrame);
  };
  arm();

  // A video frame callback can get lost when the video's source changes (camera flip). If the video has had
  // frames for a while but nothing was drawn, switch this recording to rAF. Frozen time doesn't count.
  const watchdog = setInterval(() => {
    if (!useVfc || stopped) return;
    if (isFrozen() || !hasFrame(video)) {
      lastDraw = performance.now();
      return;
    }
    if (performance.now() - lastDraw < STALL_MS) return;
    video.cancelVideoFrameCallback(vfc);
    useVfc = false;
    arm();
  }, STALL_MS / 2);

  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearInterval(watchdog);
    if (vfc && typeof video.cancelVideoFrameCallback === "function") video.cancelVideoFrameCallback(vfc);
    cancelAnimationFrame(raf);
    track.stop();
    canvas.remove();
  };

  return { track, stop };
}
