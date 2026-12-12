import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MAX_VIDEO_SECONDS } from "@/lib/limits";
import { canRecordCanvas, waitForFrame, type CanvasFeed, type CanvasPreview } from "./capture-canvas";

// In-app camera (Global Constraint 7 + demo-size uploads): at most 1080p, 5 Mbit/s,
// prefer video/mp4 else video/webm, auto-stop at 60 s.

export type CameraStatus = "idle" | "requesting" | "ready" | "denied" | "unavailable";

export const CAMERA_CONSTRAINTS = (facingMode: Facing): MediaStreamConstraints => ({
  video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } },
  audio: true,
});

export const VIDEO_BITS_PER_SECOND = 5_000_000;

/** First supported recorder mime: mp4 first, then webm. */
export function pickRecorderMime(isSupported: (m: string) => boolean): string | undefined {
  const candidates = [
    "video/mp4;codecs=avc1,mp4a",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((m) => {
    try {
      return isSupported(m);
    } catch {
      return false;
    }
  });
}

function cameraSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof window !== "undefined" &&
    typeof window.MediaRecorder !== "undefined"
  );
}

const isDenied = (err: unknown) => {
  const name = (err as DOMException)?.name;
  return name === "NotAllowedError" || name === "SecurityError";
};

export type Facing = "user" | "environment";

/** Front camera previews mirrored, like a selfie (the recorded file itself is never mirrored). */
export const isMirrored = (facing: Facing) => facing === "user";

export const otherFacing = (facing: Facing): Facing => (facing === "user" ? "environment" : "user");

/** What the recorder reads from the live camera. */
export type RecordSource = {
  video: HTMLVideoElement | null;
  videoTrack: MediaStreamTrack | null;
  audioTrack: MediaStreamTrack | null;
  /** The preview canvas while it draws the camera: recordings capture it. Null: record `videoTrack` ("raw"). */
  canvas: CanvasPreview | null;
  /** True while the camera is switching (no good frames). */
  isSwitching: () => boolean;
};

/** What CameraPreview needs from the camera (stable identity). */
export type CameraView = {
  /** Ref callback for the hidden <video> the camera plays in. */
  setVideo: (el: HTMLVideoElement | null) => void;
  /** CameraPreview hands over its drawing canvas (null when it stops drawing), so recordings can capture it. */
  setCanvas: (canvas: CanvasPreview | null) => void;
  /** True while the camera is switching: draw nothing, hold the last frame. */
  isSwitching: () => boolean;
  /** The frames the video shows now are the front camera's (preview mirrored). */
  isMirrored: () => boolean;
};

async function openVideoTrack(facing: Facing): Promise<MediaStreamTrack> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: CAMERA_CONSTRAINTS(facing).video });
  const track = stream.getVideoTracks()[0];
  if (!track) throw new DOMException("No video track", "NotReadableError");
  return track;
}

/**
 * Live camera. Starts as soon as the screen opens, which shows the browser's permission prompt on a first
 * visit (Razvan, 12 Dec: don't wait for a button). `start()` is also called on user intent (hold button,
 * double tap, flip) so a dismissed prompt can be asked again.
 * Starts on the back camera (filming the stage); `flip()` switches to the other one.
 *
 * One permission prompt, then independent tracks: the first start asks for video + audio together; the audio
 * track is kept for the whole session and a flip replaces only the video track (on iOS a second audio
 * capture mutes the first). The <video> plays a stream holding just the current video track; it is not shown:
 * CameraPreview draws it into a canvas (`view`), which is also what a recording captures.
 */
export function useCamera(enabled: boolean) {
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [facing, setFacing] = useState<Facing>("environment");
  const facingRef = useRef<Facing>("environment");
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const audioTrackRef = useRef<MediaStreamTrack | null>(null);
  const previewRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<CanvasPreview | null>(null);
  const switchingRef = useRef(false);
  const flippingRef = useRef(false);
  const aliveRef = useRef(true);
  /** Opening and switching run one after another, never interleaved. */
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());

  const serial = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const run = queueRef.current.then(task, task);
    queueRef.current = run.catch(() => {});
    return run;
  }, []);

  const attach = useCallback(() => {
    const v = videoRef.current;
    if (v && v.srcObject !== previewRef.current) {
      v.srcObject = previewRef.current;
      if (previewRef.current) void v.play().catch(() => {});
    }
  }, []);

  const showTrack = useCallback(
    (track: MediaStreamTrack | null) => {
      videoTrackRef.current = track;
      previewRef.current = track ? new MediaStream([track]) : null;
      attach();
    },
    [attach],
  );

  const open = useCallback(async (): Promise<boolean> => {
    if (!cameraSupported()) {
      setStatus("unavailable");
      return false;
    }
    setStatus("requesting");
    const { video } = CAMERA_CONSTRAINTS(facingRef.current);
    // Audio only if we don't hold a track already: it is never asked for twice.
    const audio = !audioTrackRef.current;
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio });
      } catch (err) {
        if (isDenied(err) || !audio) throw err;
        // No microphone or constraints not satisfiable: try video only.
        stream = await navigator.mediaDevices.getUserMedia({ video });
      }
      if (!aliveRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      audioTrackRef.current ??= stream.getAudioTracks()[0] ?? null;
      showTrack(stream.getVideoTracks()[0] ?? null);
      setStatus("ready");
      await waitForFrame(videoRef.current);
      return true;
    } catch (err) {
      setStatus(isDenied(err) ? "denied" : "unavailable");
      return false;
    }
  }, [showTrack]);

  /** Resolves true once the camera shows frames (asking for permission if needed). */
  const start = useCallback(
    (): Promise<boolean> => serial(async () => (videoTrackRef.current?.readyState === "live" ? true : open())),
    [serial, open],
  );

  /**
   * Switches front/back. Stops only the old video track first (many phones can't open both cameras at once),
   * keeps the audio track. Safe while recording through the canvas: the clip holds the last frame meanwhile.
   * Taps while a switch is running are ignored.
   */
  const flip = useCallback(async (): Promise<void> => {
    if (flippingRef.current) return;
    flippingRef.current = true;
    try {
      await serial(async () => {
        const next = otherFacing(facingRef.current);
        const old = videoTrackRef.current;
        if (!old) {
          // Camera not on yet: open it on the other side.
          facingRef.current = next;
          setFacing(next);
          await open();
          return;
        }
        switchingRef.current = true;
        old.stop();
        try {
          const track = await openVideoTrack(next);
          if (!aliveRef.current) {
            track.stop();
            return;
          }
          facingRef.current = next;
          showTrack(track);
          setFacing(next);
          await waitForFrame(videoRef.current);
        } catch {
          // The other camera failed: go back to the one we had.
          try {
            showTrack(await openVideoTrack(facingRef.current));
            await waitForFrame(videoRef.current);
          } catch {
            showTrack(null);
            setStatus("unavailable");
          }
        } finally {
          switchingRef.current = false;
        }
      });
    } finally {
      flippingRef.current = false;
    }
  }, [serial, open, showTrack]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      videoTrackRef.current?.stop();
      audioTrackRef.current?.stop();
      videoTrackRef.current = null;
      audioTrackRef.current = null;
      previewRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      if (!cameraSupported()) {
        await Promise.resolve();
        if (!cancelled) setStatus("unavailable");
        return;
      }
      // Ask as soon as the screen opens (the fan came here to film), unless the answer is already no.
      let denied = false;
      try {
        const p = await navigator.permissions?.query({ name: "camera" as PermissionName });
        denied = p?.state === "denied";
      } catch {
        // Permissions API without "camera" (Firefox, older Safari): just ask.
      }
      if (cancelled) return;
      if (denied) setStatus("denied");
      else void start();
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, start]);

  const setVideo = useCallback(
    (el: HTMLVideoElement | null) => {
      videoRef.current = el;
      attach();
    },
    [attach],
  );

  const isSwitching = useCallback(() => switchingRef.current, []);

  const setCanvas = useCallback((canvas: CanvasPreview | null) => {
    canvasRef.current = canvas;
  }, []);

  // facingRef changes before the new camera's first frame can be drawn (frames are held while switching).
  const mirroredNow = useCallback(() => isMirrored(facingRef.current), []);

  const view = useMemo<CameraView>(
    () => ({ setVideo, setCanvas, isSwitching, isMirrored: mirroredNow }),
    [setVideo, setCanvas, isSwitching, mirroredNow],
  );

  /** Read in event handlers only (it reads refs). */
  const source = useCallback(
    (): RecordSource => ({
      video: videoRef.current,
      videoTrack: videoTrackRef.current,
      audioTrack: audioTrackRef.current,
      canvas: canvasRef.current,
      isSwitching,
    }),
    [isSwitching],
  );

  return { status, facing, start, flip, view, source };
}

export type Recording = { file: File; durationS: number };

/** "canvas": recorded through a canvas (flip and zoom work while filming). "raw": the camera track itself. */
export type RecordMode = "canvas" | "raw";

/** MediaRecorder wrapper: start(source) then stop() resolves with the clip. */
export function useRecorder(onAutoStop: () => void) {
  const recRef = useRef<MediaRecorder | null>(null);
  const feedRef = useRef<CanvasFeed | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimers = () => {
    if (timer.current) clearTimeout(timer.current);
    if (tick.current) clearInterval(tick.current);
    timer.current = null;
    tick.current = null;
  };

  /**
   * Starts recording; returns how, or null if this browser can't record. "canvas" records the preview canvas
   * (drawn at `getZoom()` while recording); without one, or without canvas.captureStream, the camera track.
   */
  const start = useCallback(
    (src: RecordSource, getZoom: () => number): RecordMode | null => {
      const feed = canRecordCanvas() && src.canvas ? src.canvas.capture(getZoom) : null;
      const videoTrack = feed?.track ?? src.videoTrack;
      if (!videoTrack) return null;
      const stream = new MediaStream(src.audioTrack ? [videoTrack, src.audioTrack] : [videoTrack]);
      const mimeType = pickRecorderMime((m) => MediaRecorder.isTypeSupported(m));
      let rec: MediaRecorder;
      try {
        rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: VIDEO_BITS_PER_SECOND });
        chunks.current = [];
        rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
        rec.start(1000);
      } catch {
        feed?.stop();
        return null;
      }
      recRef.current = rec;
      feedRef.current = feed;
      startedAt.current = performance.now();
      setElapsed(0);
      tick.current = setInterval(() => setElapsed((performance.now() - startedAt.current) / 1000), 250);
      // A little under the limit, so the file never measures over 60 s.
      timer.current = setTimeout(onAutoStop, (MAX_VIDEO_SECONDS - 0.2) * 1000);
      return feed ? "canvas" : "raw";
    },
    [onAutoStop],
  );

  const stop = useCallback((): Promise<Recording | null> => {
    const rec = recRef.current;
    const feed = feedRef.current;
    clearTimers();
    recRef.current = null;
    feedRef.current = null;
    if (!rec || rec.state === "inactive") {
      feed?.stop();
      return Promise.resolve(null);
    }
    const durationS = Math.min(MAX_VIDEO_SECONDS, (performance.now() - startedAt.current) / 1000);
    return new Promise((resolve) => {
      rec.onstop = () => {
        // The canvas track ends only now, so the recorder gets every frame.
        feed?.stop();
        const type = (rec.mimeType || "video/webm").split(";")[0];
        const ext = type === "video/mp4" ? "mp4" : "webm";
        const blob = new Blob(chunks.current, { type });
        chunks.current = [];
        resolve({ file: new File([blob], `clip-${Date.now()}.${ext}`, { type }), durationS });
      };
      rec.stop();
    });
  }, []);

  useEffect(
    () => () => {
      clearTimers();
      if (recRef.current && recRef.current.state !== "inactive") recRef.current.stop();
      feedRef.current?.stop();
      recRef.current = null;
      feedRef.current = null;
    },
    [],
  );

  return { start, stop, elapsed, isRecording: () => recRef.current !== null };
}
