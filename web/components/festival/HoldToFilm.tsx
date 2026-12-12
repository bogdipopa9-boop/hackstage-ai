"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { useRecorder, type Recording } from "@/lib/client/camera";
import { formatDuration } from "@/lib/client/format";

/** V2Capture: 92 px record button, 52 px above the bottom edge (the flip button lines up with its centre). */
export const RECORD_SIZE = 92;
export const RECORD_BOTTOM = 52;

/**
 * White hold-to-film button (V2Capture): records while held (pointer capture, so releasing
 * anywhere stops), auto-stops at 60 s. The first press may only ask for camera permission.
 */
export function HoldToFilm({
  preview = false,
  startCamera,
  onFilmingChange,
  onRecorded,
}: {
  preview?: boolean;
  startCamera: () => Promise<MediaStream | null>;
  onFilmingChange: (filming: boolean) => void;
  onRecorded: (rec: Recording) => void;
}) {
  const [filming, setFilming] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const pressed = useRef(false);
  const finishRef = useRef<() => void>(() => {});
  const autoStop = useCallback(() => finishRef.current(), []);
  const recorder = useRecorder(autoStop);

  const finish = useCallback(async () => {
    pressed.current = false;
    if (!recorder.isRecording()) return;
    setFilming(false);
    onFilmingChange(false);
    const rec = await recorder.stop();
    if (!rec) return;
    if (rec.durationS < 0.5 || rec.file.size === 0) {
      setHint("Hold the button to film");
      return;
    }
    onRecorded(rec);
  }, [recorder, onFilmingChange, onRecorded]);

  useEffect(() => {
    finishRef.current = () => void finish();
  }, [finish]);

  const onDown = async (e: PointerEvent<HTMLButtonElement>) => {
    if (preview) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore (synthetic events)
    }
    pressed.current = true;
    setHint(null);
    const stream = await startCamera();
    if (!stream || !pressed.current) {
      if (stream) setHint("Hold the button to film");
      return;
    }
    if (recorder.start(stream)) {
      setFilming(true);
      onFilmingChange(true);
    } else {
      setHint("This browser can't record video. Use + instead.");
    }
  };

  const onUp = () => {
    if (preview) return;
    void finish();
  };

  return (
    <>
      {filming || hint ? (
        <div
          className="pointer-events-none absolute inset-x-0 flex justify-center"
          style={{ bottom: `calc(${RECORD_BOTTOM}px + ${RECORD_SIZE}px + 16px + env(safe-area-inset-bottom))` }}
        >
          {filming ? (
            <div className="flex items-center gap-2 text-sm font-bold tabular-nums text-white">
              <span className="h-2 w-2 rounded-full bg-[#FF3B30]" />
              {formatDuration(recorder.elapsed)} / 1:00
            </div>
          ) : (
            <div className="text-sm font-semibold text-white/75">{hint}</div>
          )}
        </div>
      ) : null}
      <button
        type="button"
        aria-label="Hold to film"
        draggable={false}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onContextMenu={(e) => e.preventDefault()}
        className="no-callout absolute left-1/2 flex touch-none select-none items-center justify-center rounded-full transition-[transform,background] duration-200"
        style={{
          width: RECORD_SIZE,
          height: RECORD_SIZE,
          bottom: `calc(${RECORD_BOTTOM}px + env(safe-area-inset-bottom))`,
          background: filming ? "rgba(255,255,255,0.16)" : "#FFFFFF",
          boxShadow: filming
            ? "inset 0 0 0 4px #FFFFFF"
            : "inset 0 0 0 5px #FFFFFF, inset 0 0 0 7px rgba(0,0,0,0.16)",
          transform: `translateX(-50%) scale(${filming ? 1.1 : 1})`,
        }}
      >
        {filming ? <span aria-hidden="true" className="h-[30px] w-[30px] rounded-full bg-[#FF3B30]" /> : null}
      </button>
    </>
  );
}
