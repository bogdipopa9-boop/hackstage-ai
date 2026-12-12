import { create } from "zustand";
import type { MediaType } from "@/lib/types/db";
import { trimFields } from "@/lib/trim";
import { api } from "./api";
import type { MediaItem } from "./media-store";
import { isOnline, waitOnline } from "./online";
import { browserClient, ensureSession } from "./session";
import { runQueue, type TaskStatus, type Uploader } from "./upload-queue";

// Spec 07 "Upload sequence": submission -> signed URLs -> uploadToSignedUrl (3 parallel, 2 retries)
// -> complete with the ids that finished. Files never pass through route handlers.

export type UploadFile = {
  key: string;
  name: string;
  file: File;
  previewUrl: string;
  type: MediaType;
  mime: string;
  size: number;
  duration?: number;
  width?: number;
  height?: number;
  trim_start_s?: number;
  trim_end_s?: number;
  status: TaskStatus;
  progress: number;
  error?: string;
};

type Phase = "idle" | "sending" | "finished" | "error";

type UploadState = {
  slug: string | null;
  festivalId: string | null;
  consentText: string;
  phase: Phase;
  files: UploadFile[];
  /** Files confirmed by /complete across all batches. */
  sentCount: number;
  error: string | null;
  start: (args: { slug: string; festivalId: string; consentText: string; items: MediaItem[] }) => void;
  retryFailed: () => void;
  skipFailed: () => void;
  reset: () => void;
};

type Target = { media_id: string; path: string; token: string };

/** Real uploader: supabase uploadToSignedUrl has no progress events, so progress is estimated
 * from the file size (~1.5 MB/s, capped at 95 %) and jumps to 100 % when the request resolves. */
function storageUploader(): Uploader<{ file: UploadFile; target: Target }> {
  return async ({ file, target }, onProgress) => {
    const sb = browserClient();
    if (!sb) throw new Error("Supabase is not configured");
    const expectedMs = Math.max(1500, (file.size / (1.5 * 1024 * 1024)) * 1000);
    const started = performance.now();
    const timer = setInterval(() => {
      const t = (performance.now() - started) / expectedMs;
      onProgress(Math.min(0.95, 1 - Math.exp(-2.2 * t)));
    }, 200);
    try {
      const { error } = await sb.storage.from("media").uploadToSignedUrl(target.path, target.token, file.file, {
        contentType: file.mime,
      });
      if (error) throw error;
    } finally {
      clearInterval(timer);
    }
  };
}

/** Trim fields for one video (null when untrimmed); photos send none. */
function uploadTrim(f: Pick<UploadFile, "duration" | "trim_start_s" | "trim_end_s">) {
  const trim = f.trim_start_s !== undefined && f.trim_end_s !== undefined ? { start: f.trim_start_s, end: f.trim_end_s } : null;
  return trimFields(trim, f.duration);
}

async function sendBatch(
  festivalId: string,
  consentText: string,
  files: UploadFile[],
  onFile: (key: string, patch: Partial<UploadFile>) => void,
): Promise<number> {
  await waitOnline();
  await ensureSession();
  const { submission_id } = await api<{ submission_id: string }>(`/api/festivals/${festivalId}/submissions`, {
    method: "POST",
    body: { consent: true, consent_text: consentText },
  });
  const targets = await api<Target[]>(`/api/submissions/${submission_id}/media`, {
    method: "POST",
    body: {
      files: files.map((f) => ({
        type: f.type,
        mime_type: f.mime,
        size_bytes: f.size,
        duration_s: f.duration !== undefined ? Math.round(f.duration * 100) / 100 : undefined,
        width: f.width ? Math.round(f.width) : undefined,
        height: f.height ? Math.round(f.height) : undefined,
        ...(f.type === "video" ? uploadTrim(f) : {}),
      })),
    },
  });
  const tasks = files.map((file, i) => ({ file, target: targets[i] }));
  const states = await runQueue(tasks, {
    upload: storageUploader(),
    concurrency: 3,
    retries: 2,
    isOnline,
    waitOnline,
    onChange: (i, s) => onFile(files[i].key, { status: s.status, progress: s.progress, error: s.error }),
  });
  const done = tasks.filter((_, i) => states[i].status === "done").map((t) => t.target.media_id);
  if (!done.length) return 0;
  await waitOnline();
  const res = await api<{ media_count: number }>(`/api/submissions/${submission_id}/complete`, {
    method: "POST",
    body: { uploaded_media_ids: done },
  });
  return Math.min(done.length, res.media_count);
}

export const useUploads = create<UploadState>((set, get) => {
  const patchFile = (key: string, patch: Partial<UploadFile>) =>
    set((s) => ({ files: s.files.map((f) => (f.key === key ? { ...f, ...patch } : f)) }));

  const run = async (batch: UploadFile[]) => {
    const { festivalId, consentText } = get();
    if (!festivalId) return;
    set({ phase: "sending", error: null });
    try {
      const sent = await sendBatch(festivalId, consentText, batch, patchFile);
      set((s) => ({ sentCount: s.sentCount + sent, phase: "finished" }));
    } catch (err) {
      // The batch never started or /complete failed: nothing was confirmed, so every file in it
      // counts as failed (Retry sends them again in a new submission).
      const message = err instanceof Error ? err.message : "Upload failed";
      batch.forEach((f) => patchFile(f.key, { status: "failed", progress: 0, error: message }));
      set({ phase: "error", error: message });
    }
  };

  return {
    slug: null,
    festivalId: null,
    consentText: "",
    phase: "idle",
    files: [],
    sentCount: 0,
    error: null,
    start: ({ slug, festivalId, consentText, items }) => {
      get().files.forEach((f) => URL.revokeObjectURL(f.previewUrl));
      const files: UploadFile[] = items
        .filter((i) => i.type !== null)
        .map((i) => ({
          key: i.id,
          name: i.file.name || (i.type === "video" ? "clip.mp4" : "photo.jpg"),
          file: i.file,
          previewUrl: i.url,
          type: i.type as MediaType,
          mime: i.mime,
          size: i.size,
          duration: i.duration,
          width: i.width,
          height: i.height,
          trim_start_s: i.trim_start_s,
          trim_end_s: i.trim_end_s,
          status: "queued",
          progress: 0,
        }));
      set({ slug, festivalId, consentText, files, sentCount: 0, error: null, phase: "sending" });
      void run(files);
    },
    retryFailed: () => {
      const failed = get().files.filter((f) => f.status === "failed");
      if (!failed.length) return;
      failed.forEach((f) => patchFile(f.key, { status: "queued", progress: 0, error: undefined }));
      void run(get().files.filter((f) => failed.some((x) => x.key === f.key)));
    },
    skipFailed: () => {
      const failed = get().files.filter((f) => f.status === "failed");
      failed.forEach((f) => URL.revokeObjectURL(f.previewUrl));
      set((s) => ({ files: s.files.filter((f) => f.status !== "failed"), phase: "finished", error: null }));
    },
    reset: () => {
      get().files.forEach((f) => URL.revokeObjectURL(f.previewUrl));
      set({ slug: null, festivalId: null, files: [], sentCount: 0, phase: "idle", error: null });
    },
  };
});
