import { useCallback, useRef, useState, type PointerEvent } from "react";
import { asTap, isDoubleTap, zoomDragMove, zoomDragStart, type Press, type Tap, type ZoomDrag } from "./capture-gestures";

/**
 * Zoom level shared by the label and the camera canvas (preview and recording are one canvas, drawn at
 * `getZoom()` while recording). The canvas reads `getZoom()` every frame, so the ref holds the exact value;
 * the state (for rendering) is rounded.
 */
export function useZoom() {
  const [zoom, setZoomState] = useState(1);
  const ref = useRef(1);
  const getZoom = useCallback(() => ref.current, []);
  const setZoom = useCallback((z: number) => {
    ref.current = z;
    setZoomState(Math.round(z * 100) / 100);
  }, []);
  return { zoom, getZoom, setZoom };
}

/** Pointers on buttons and links belong to them, not to the screen. */
const onControl = (target: EventTarget) => target instanceof Element && !!target.closest("button, a, input, label");

type Down = Press & { maxMoved: number };

/**
 * Pointer handlers for the whole capture screen (not its buttons): a double tap calls `onDoubleTap`; with
 * `zoomEnabled`, a vertical drag zooms (up = in). Pointer Events only; the screen needs `touch-action: none`.
 */
export function useScreenGestures({
  enabled,
  onDoubleTap,
  zoomEnabled,
  getZoom,
  setZoom,
}: {
  enabled: boolean;
  onDoubleTap?: () => void;
  zoomEnabled: boolean;
  getZoom: () => number;
  setZoom: (z: number) => void;
}) {
  const downs = useRef(new Map<number, Down>());
  const lastTap = useRef<Tap | null>(null);
  const drag = useRef<{ id: number; drag: ZoomDrag } | null>(null);

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (!enabled || onControl(e.target)) return;
      downs.current.set(e.pointerId, { x: e.clientX, y: e.clientY, downT: e.timeStamp, maxMoved: 0 });
      if (zoomEnabled && !drag.current) drag.current = { id: e.pointerId, drag: zoomDragStart(e.clientY, getZoom()) };
    },
    [enabled, zoomEnabled, getZoom],
  );

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      const d = downs.current.get(e.pointerId);
      if (!d) return;
      d.maxMoved = Math.max(d.maxMoved, Math.hypot(e.clientX - d.x, e.clientY - d.y));
      const g = drag.current;
      if (!g || g.id !== e.pointerId || !zoomEnabled) return;
      const next = zoomDragMove(g.drag, e.clientY);
      g.drag = next.drag;
      setZoom(next.zoom);
    },
    [zoomEnabled, setZoom],
  );

  const end = useCallback((e: PointerEvent<HTMLElement>): Down | undefined => {
    const d = downs.current.get(e.pointerId);
    downs.current.delete(e.pointerId);
    if (drag.current?.id === e.pointerId) drag.current = null;
    return d;
  }, []);

  const onPointerUp = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      const d = end(e);
      if (!d) return;
      const moved = Math.max(d.maxMoved, Math.hypot(e.clientX - d.x, e.clientY - d.y));
      const tap = asTap(d, e.timeStamp, moved);
      if (tap && isDoubleTap(lastTap.current, tap)) {
        lastTap.current = null;
        onDoubleTap?.();
      } else {
        lastTap.current = tap;
      }
    },
    [end, onDoubleTap],
  );

  const onPointerCancel = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      end(e);
      lastTap.current = null;
    },
    [end],
  );

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
}
