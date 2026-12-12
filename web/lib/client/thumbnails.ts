// Filmstrip for the trim strip (V2Review): ~10 frames grabbed in the browser with a hidden
// <video> and a canvas at evenly spaced times. Best effort: a frame that can't be read stays dark.

export const THUMB_COUNT = 10;
/** Twice the 52 px strip height, for sharp frames on retina screens. */
export const THUMB_HEIGHT = 104;

const STEP_TIMEOUT_MS = 5000;

/** Capture times: the middle of each of `count` equal slices of the clip. */
export function thumbnailTimes(duration: number, count = THUMB_COUNT): number[] {
  if (!Number.isFinite(duration) || duration <= 0 || count < 1) return [];
  const step = duration / count;
  return Array.from({ length: count }, (_, i) => (i + 0.5) * step);
}

function waitFor(el: HTMLVideoElement, event: string, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      el.removeEventListener(event, ok);
      el.removeEventListener("error", fail);
      signal?.removeEventListener("abort", fail);
    };
    const ok = () => {
      cleanup();
      resolve();
    };
    const fail = () => {
      cleanup();
      reject(new Error(`video ${event} failed`));
    };
    const timer = setTimeout(fail, STEP_TIMEOUT_MS);
    el.addEventListener(event, ok, { once: true });
    el.addEventListener("error", fail, { once: true });
    signal?.addEventListener("abort", fail, { once: true });
  });
}

/** Calls `onFrame(i, dataUrl)` as each frame is ready. Never throws. */
export async function extractThumbnails(
  url: string,
  duration: number,
  onFrame: (index: number, src: string) => void,
  signal?: AbortSignal,
  count = THUMB_COUNT,
): Promise<void> {
  const times = thumbnailTimes(duration, count);
  if (!times.length || typeof document === "undefined") return;
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  try {
    const loaded = waitFor(v, "loadedmetadata", signal);
    v.src = url;
    v.load();
    await loaded;
    const ratio = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 9 / 16;
    const canvas = document.createElement("canvas");
    canvas.height = THUMB_HEIGHT;
    canvas.width = Math.max(1, Math.round(THUMB_HEIGHT * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    for (let i = 0; i < times.length; i++) {
      if (signal?.aborted) return;
      const seeked = waitFor(v, "seeked", signal);
      v.currentTime = times[i];
      await seeked;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      onFrame(i, canvas.toDataURL("image/jpeg", 0.7));
    }
  } catch {
    // Unreadable or aborted: the remaining frames stay dark.
  } finally {
    v.removeAttribute("src");
    v.load();
  }
}
