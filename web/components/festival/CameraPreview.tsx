"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Full-bleed live camera preview. The <video> is sized in pixels to cover its box (computed from the
 * camera's real frame size) instead of relying on `object-fit: cover`: on iPhone Safari the camera layer
 * was seen fitted small in the middle of the screen (Razvan, 12 Dec). Resizing the element whenever the
 * frame size changes (first frame, rotation, camera flip) also makes Safari lay the camera layer out again.
 * Until the first frame is known it falls back to plain object-fit.
 */
export function CameraPreview({
  setVideo,
  live,
  mirrored,
  zoom,
}: {
  setVideo: (el: HTMLVideoElement | null) => void;
  /** Camera is delivering frames: fade the preview in. */
  live: boolean;
  mirrored: boolean;
  /** Same zoom as the recorded canvas (centre crop), shown with a CSS scale. */
  zoom: number;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  const measure = useCallback(() => {
    const box = boxRef.current;
    const v = videoRef.current;
    if (!box || !v || !v.videoWidth || !v.videoHeight) return;
    const bw = box.clientWidth;
    const bh = box.clientHeight;
    if (!bw || !bh) return;
    const s = Math.max(bw / v.videoWidth, bh / v.videoHeight);
    const w = Math.ceil(v.videoWidth * s);
    const h = Math.ceil(v.videoHeight * s);
    setSize((cur) => (cur && cur.w === w && cur.h === h ? cur : { w, h }));
  }, []);

  const attach = useCallback(
    (el: HTMLVideoElement | null) => {
      videoRef.current = el;
      setVideo(el);
    },
    [setVideo],
  );

  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(box);
    return () => ro.disconnect();
  }, [measure]);

  const transform = `translate(-50%, -50%)${mirrored ? " scaleX(-1)" : ""}${zoom > 1 ? ` scale(${zoom})` : ""}`;

  return (
    <div ref={boxRef} aria-hidden="true" className="absolute inset-0 overflow-hidden">
      <video
        ref={attach}
        autoPlay
        muted
        playsInline
        onLoadedMetadata={measure}
        onLoadedData={measure}
        onResize={measure}
        onPlaying={measure}
        className="absolute left-1/2 top-1/2 max-w-none object-cover transition-opacity duration-300"
        style={{
          width: size ? size.w : "100%",
          height: size ? size.h : "100%",
          opacity: live ? 1 : 0,
          transform,
        }}
      />
    </div>
  );
}
