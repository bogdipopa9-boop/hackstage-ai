"use client";

import { useCallback, useEffect, useState } from "react";
import type { CameraView } from "@/lib/client/camera";
import { context2d, startCanvasPreview } from "@/lib/client/capture-canvas";

/**
 * Full-bleed live camera. What the fan sees is a canvas the camera is drawn into on every camera frame (cover fit,
 * the recording's zoom; mirrored for the front camera with a CSS transform the drawing loop sets), and that same
 * canvas is what a recording captures. Safari's own camera layer is not shown: on iPhone it painted the camera
 * small in the middle of the screen once a recording started, although the <video> box was right (Razvan, 12 Dec).
 *
 * The <video> only feeds the canvas. It stays rendered at full size under the canvas with opacity 0.01: iOS stops
 * delivering frames to a display:none video and pauses muted autoplay videos it considers invisible (no box,
 * visibility:hidden or outside the viewport); opacity is not one of those checks, and the tiny non-zero value keeps
 * the layer composited too. The opaque canvas covers it completely. If the canvas can't draw (no 2D context, or
 * drawing keeps failing), the <video> is shown instead, as before.
 */
export function CameraPreview({
  view,
  live,
  mirrored,
}: {
  view: CameraView;
  /** Camera is on: fade the preview in. */
  live: boolean;
  /** Front camera, for the fallback <video> (the canvas mirrors itself, in step with its frames). */
  mirrored: boolean;
}) {
  const [video, setVideoEl] = useState<HTMLVideoElement | null>(null);
  const [canvas, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const [failed, setFailed] = useState(false);

  const attachVideo = useCallback(
    (el: HTMLVideoElement | null) => {
      view.setVideo(el);
      setVideoEl(el);
    },
    [view],
  );

  const attachCanvas = useCallback((el: HTMLCanvasElement | null) => {
    if (el && !context2d(el)) {
      setFailed(true);
      setCanvasEl(null);
      return;
    }
    setCanvasEl(el);
  }, []);

  useEffect(() => {
    if (!live || !video || !canvas || failed) return;
    const preview = startCanvasPreview(video, canvas, {
      isFrozen: view.isSwitching,
      isMirrored: view.isMirrored,
      onFail: () => setFailed(true),
    });
    if (!preview) return;
    view.setCanvas(preview);
    return () => {
      view.setCanvas(null);
      preview.stop();
    };
  }, [live, video, canvas, failed, view]);

  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
      <video
        ref={attachVideo}
        autoPlay
        muted
        playsInline
        className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
        style={{
          opacity: failed ? (live ? 1 : 0) : 0.01,
          transform: failed && mirrored ? "scaleX(-1)" : undefined,
        }}
      />
      {!failed ? (
        <canvas
          ref={attachCanvas}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
          style={{ opacity: live ? 1 : 0 }}
        />
      ) : null}
    </div>
  );
}
