// Pure gesture and frame math for the in-app camera (FestivalCapture / HoldToFilm). No DOM here.

/** Shorter recordings are discarded with the "Hold the button to film" hint. */
export const MIN_CLIP_S = 0.5;

/** A press that wanders further than this is a drag, not a tap. */
export const TAP_SLOP_PX = 10;
/** A press held longer than this is not a tap (stops a slow press-and-release counting as half a double tap). */
export const TAP_MAX_MS = 350;
/** Second tap must land this soon after the first one ended ... */
export const DOUBLE_TAP_MS = 300;
/** ... and this close to it. */
export const DOUBLE_TAP_PX = 40;

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 6;
/** Vertical travel that doubles (up) or halves (down) the zoom: 1x to 6x in about 390 px. */
export const PX_PER_DOUBLING = 150;
/** Finger jitter while holding the button must not zoom. */
export const ZOOM_DEAD_PX = 12;

/** A drag on the record button picks its axis once the finger is this far from where it went down. */
export const AXIS_DEAD_PX = ZOOM_DEAD_PX;
/** Sliding the holding finger this far right (from where it went down) locks the recording at once. */
export const LOCK_SLIDE_PX = 80;

/**
 * Slide-to-lock track (HoldToFilm), in px from the record button's centre, in the same row to its right (the
 * flip button mirrors it on the left, centre 112 px out). A glass pill from `start` (just clear of the 1.1x
 * scaled 92 px button, radius 50.6) under a round lock target of `targetSize`, centred `targetX` out. The
 * whole thing reaches `targetX + targetSize / 2` = 144 px right of centre: 16 px short of a 320 px screen's edge.
 */
export const LOCK_TRACK = { start: 56, height: 40, targetX: 120, targetSize: 48 } as const;

/**
 * Where the track's knob is for a slide progress (0..1), as its centre's px from the record centre: from the
 * track's left end to the lock target. It moves 44 px while the finger moves 68, so for a press near the
 * button's centre it runs ahead of (right of) the thumb and stays visible. The accent fill ends half a track
 * height past it.
 */
export function lockKnobX(progress: number): number {
  const { start, height, targetX } = LOCK_TRACK;
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const from = start + height / 2;
  return from + p * (targetX - from);
}

/** Axis of one drag on the record button: "x" slides to lock, "y" zooms, null while still in the dead zone. */
export type DragAxis = "x" | "y" | null;

/**
 * Decides the axis once, when the finger first leaves the AXIS_DEAD_PX circle, and keeps it until the finger
 * lifts (pass the previous result back in). Mostly horizontal is "x"; mostly vertical, or exactly diagonal, is "y".
 */
export function dragAxis(axis: DragAxis, dx: number, dy: number): DragAxis {
  if (axis) return axis;
  if (!(Math.hypot(dx, dy) >= AXIS_DEAD_PX)) return null; // also NaN
  return Math.abs(dx) > Math.abs(dy) ? "x" : "y";
}

/**
 * How far a horizontal drag is toward locking, 0..1 (1 = lock now): 0 up to the dead zone, then linear up to
 * LOCK_SLIDE_PX of rightward travel, so the feedback starts where the axis is picked, without a jump.
 * Leftward travel is 0 (it does nothing).
 */
export function lockSlideProgress(dx: number): number {
  const travel = dx - AXIS_DEAD_PX;
  if (!(travel > 0)) return 0;
  return Math.min(1, travel / (LOCK_SLIDE_PX - AXIS_DEAD_PX));
}

/** Long edge of the recorded frame (1080p). */
export const MAX_FRAME_EDGE = 1920;

export const clampZoom = (z: number) => (Number.isFinite(z) ? Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)) : MIN_ZOOM);

/** "2.4x" while zoomed in; null at (about) 1x, where nothing is shown. */
export function zoomLabel(zoom: number): string | null {
  const z = clampZoom(zoom);
  const text = z.toFixed(1);
  return text === "1.0" ? null : `${text}x`;
}

/**
 * One vertical zoom drag. `y0`/`z0` is the anchor: zoom = z0 * 2^(-(y - y0) / PX_PER_DOUBLING), so up zooms in
 * and down zooms out, exponentially (each 150 px feels like the same step at 1x and at 5x).
 */
export type ZoomDrag = { y0: number; z0: number; engaged: boolean };

export function zoomDragStart(y: number, zoom: number): ZoomDrag {
  return { y0: y, z0: clampZoom(zoom), engaged: false };
}

export function zoomDragMove(drag: ZoomDrag, y: number): { drag: ZoomDrag; zoom: number } {
  const { z0 } = drag;
  let { y0, engaged } = drag;
  if (!engaged) {
    const dy = y - y0;
    if (Math.abs(dy) < ZOOM_DEAD_PX) return { drag, zoom: z0 };
    // Start counting from the edge of the dead zone, so the zoom doesn't jump.
    y0 += Math.sign(dy) * ZOOM_DEAD_PX;
    engaged = true;
  }
  const raw = z0 * 2 ** (-(y - y0) / PX_PER_DOUBLING);
  const zoom = clampZoom(raw);
  // Re-anchor at the limits: sliding past 6x and back starts zooming out at once.
  if (zoom !== raw) return { drag: { y0: y, z0: zoom, engaged }, zoom };
  return { drag: { y0, z0, engaged }, zoom };
}

export type Press = { x: number; y: number; downT: number };
export type Tap = { x: number; y: number; downT: number; upT: number };

/** The finished press as a tap, or null if it moved more than TAP_SLOP_PX at any point or was held too long. */
export function asTap(press: Press, upT: number, maxMovedPx: number): Tap | null {
  if (maxMovedPx > TAP_SLOP_PX || upT - press.downT > TAP_MAX_MS) return null;
  return { x: press.x, y: press.y, downT: press.downT, upT };
}

/** Two taps close in time and place (the second one started within DOUBLE_TAP_MS of the first ending). */
export function isDoubleTap(first: Tap | null, second: Tap): boolean {
  if (!first) return false;
  const gap = second.downT - first.upT;
  return gap >= 0 && gap <= DOUBLE_TAP_MS && Math.hypot(second.x - first.x, second.y - first.y) <= DOUBLE_TAP_PX;
}

/** Recorded frame size: the camera frame, long edge capped at 1920, even sides (encoders want them). */
export function frameSize(width: number, height: number, maxEdge = MAX_FRAME_EDGE): { width: number; height: number } | null {
  if (!(width > 0 && height > 0)) return null;
  const s = Math.min(1, maxEdge / Math.max(width, height));
  const even = (n: number) => Math.max(2, 2 * Math.round((n * s) / 2));
  return { width: even(width), height: even(height) };
}

/**
 * Source rectangle to draw into a dstW x dstH frame: "cover" fit (a camera with another aspect after a flip still
 * fills the frame), then the centre cropped by the zoom factor. This crop is the zoom in the recorded video.
 */
export function coverCrop(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  zoom: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const scale = Math.max(dstW / srcW, dstH / srcH) * clampZoom(zoom);
  const sw = dstW / scale;
  const sh = dstH / scale;
  return { sx: (srcW - sw) / 2, sy: (srcH - sh) / 2, sw, sh };
}
