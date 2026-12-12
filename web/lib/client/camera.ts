import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_VIDEO_SECONDS } from "@/lib/limits";

// In-app camera (Global Constraint 7 + demo-size uploads): at most 1080p, 5 Mbit/s,
// prefer video/mp4 else video/webm, recording while the button is held, auto-stop at 60 s.

export type CameraStatus = "idle" | "requesting" | "ready" | "denied" | "unavailable";

export const CAMERA_CONSTRAINTS = (facingMode: "user" | "environment"): MediaStreamConstraints => ({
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

/**
 * Live camera stream. Starts on its own only if permission was already granted (no prompt on load);
 * otherwise `start()` is called on user intent (first press of the hold button).
 */
export function useCamera(enabled: boolean) {
  const [status, setStatus] = useState<CameraStatus>("idle");
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const attach = useCallback(() => {
    const v = videoRef.current;
    if (v && streamRef.current && v.srcObject !== streamRef.current) {
      v.srcObject = streamRef.current;
      void v.play().catch(() => {});
    }
  }, []);

  const start = useCallback(async (): Promise<MediaStream | null> => {
    if (streamRef.current) return streamRef.current;
    if (!cameraSupported()) {
      setStatus("unavailable");
      return null;
    }
    setStatus("requesting");
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS("environment"));
      } catch (err) {
        const name = (err as DOMException)?.name;
        if (name === "NotAllowedError" || name === "SecurityError") throw err;
        // No microphone or constraints not satisfiable: try video only.
        stream = await navigator.mediaDevices.getUserMedia({ video: CAMERA_CONSTRAINTS("environment").video });
      }
      streamRef.current = stream;
      setStatus("ready");
      attach();
      return stream;
    } catch (err) {
      const name = (err as DOMException)?.name;
      setStatus(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
      return null;
    }
  }, [attach]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      if (!cameraSupported()) {
        await Promise.resolve();
        if (!cancelled) setStatus("unavailable");
        return;
      }
      try {
        const p = await navigator.permissions?.query({ name: "camera" as PermissionName });
        if (cancelled || !p) return;
        if (p.state === "granted") void start();
        else if (p.state === "denied") setStatus("denied");
      } catch {
        // Permissions API without "camera" (Firefox, older Safari): wait for user intent.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, start]);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    },
    [],
  );

  const setVideo = useCallback(
    (el: HTMLVideoElement | null) => {
      videoRef.current = el;
      attach();
    },
    [attach],
  );

  return { status, start, setVideo };
}

export type Recording = { file: File; durationS: number };

/** MediaRecorder wrapper: start(stream) then stop() resolves with the clip. */
export function useRecorder(onAutoStop: () => void) {
  const recRef = useRef<MediaRecorder | null>(null);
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

  const start = useCallback(
    (stream: MediaStream): boolean => {
      const mimeType = pickRecorderMime((m) => MediaRecorder.isTypeSupported(m));
      let rec: MediaRecorder;
      try {
        rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: VIDEO_BITS_PER_SECOND });
      } catch {
        return false;
      }
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.start(1000);
      recRef.current = rec;
      startedAt.current = performance.now();
      setElapsed(0);
      tick.current = setInterval(() => setElapsed((performance.now() - startedAt.current) / 1000), 250);
      timer.current = setTimeout(onAutoStop, MAX_VIDEO_SECONDS * 1000);
      return true;
    },
    [onAutoStop],
  );

  const stop = useCallback((): Promise<Recording | null> => {
    const rec = recRef.current;
    clearTimers();
    recRef.current = null;
    if (!rec || rec.state === "inactive") return Promise.resolve(null);
    const durationS = Math.min(MAX_VIDEO_SECONDS, (performance.now() - startedAt.current) / 1000);
    return new Promise((resolve) => {
      rec.onstop = () => {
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
    },
    [],
  );

  return { start, stop, elapsed, isRecording: () => recRef.current !== null };
}
