import { create } from "zustand";
import {
  IMAGE_MIME_TYPES,
  MAX_FILES_PER_SUBMISSION,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_SECONDS,
  VIDEO_MIME_TYPES,
} from "@/lib/limits";
import type { MediaType } from "@/lib/types/db";
import { clampTrim, isTrimmed, roundTrim } from "@/lib/trim";
import { downscaleImage } from "./downscale";
import { measureImage, measureVideo } from "./measure";

// ---------- pure limit checks (spec 07 "Limits") ----------

export type MediaIssue = "bad_type" | "too_big" | "too_long" | "too_many";

const EXT_MIME: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  qt: "video/quicktime",
  webm: "video/webm",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  heic: "image/heic",
  heif: "image/heic",
  webp: "image/webp",
};

/** Browser mime with codec params stripped; falls back to the extension (HEIC often has no type). */
export function normalizeMime(type: string, name: string): string {
  const t = type.split(";")[0].trim().toLowerCase();
  if (t === "image/heif") return "image/heic";
  if (t === "image/jpg") return "image/jpeg";
  if (t) return t;
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return EXT_MIME[ext] ?? "";
}

export function mediaTypeOf(mime: string): MediaType | null {
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("image/")) return "image";
  return null;
}

export type LimitInput = { mime: string; size: number; duration?: number };

/** First broken rule for one file, or null when it may be sent. */
export function checkLimits(f: LimitInput): MediaIssue | null {
  const type = mediaTypeOf(f.mime);
  if (type === "video") {
    if (!(VIDEO_MIME_TYPES as readonly string[]).includes(f.mime)) return "bad_type";
    if (f.size > MAX_VIDEO_BYTES) return "too_big";
    if (f.duration !== undefined && f.duration > MAX_VIDEO_SECONDS) return "too_long";
    return null;
  }
  if (type === "image") {
    if (!(IMAGE_MIME_TYPES as readonly string[]).includes(f.mime)) return "bad_type";
    if (f.size > MAX_IMAGE_BYTES) return "too_big";
    return null;
  }
  return "bad_type";
}

/** Valid items past the per-submission cap get "too_many" (derived, so removing one frees a slot). */
export function applyCountLimit<T extends { issue: MediaIssue | null }>(items: T[], max = MAX_FILES_PER_SUBMISSION): T[] {
  let valid = 0;
  return items.map((it) => {
    if (it.issue) return it;
    valid += 1;
    return valid > max ? { ...it, issue: "too_many" as const } : it;
  });
}

export function issueLabel(issue: MediaIssue): string {
  switch (issue) {
    case "too_long":
      return "Too long";
    case "too_big":
      return "Too big";
    case "too_many":
      return "Over 20";
    default:
      return "Not supported";
  }
}

/** Banner text for the over-limit state. */
export function issueSummary(items: { issue: MediaIssue | null }[]): string | null {
  const count = (k: MediaIssue) => items.filter((i) => i.issue === k).length;
  const parts: string[] = [];
  const long = count("too_long");
  const big = count("too_big");
  const bad = count("bad_type");
  const many = count("too_many");
  if (long) parts.push(`${long} ${long === 1 ? "clip is" : "clips are"} over ${MAX_VIDEO_SECONDS} seconds`);
  if (big) parts.push(`${big} ${big === 1 ? "file is" : "files are"} too big (max 200 MB video, 20 MB photo)`);
  if (bad) parts.push(`${bad} ${bad === 1 ? "file isn't" : "files aren't"} a supported photo or video`);
  if (many) parts.push(`${many} over the ${MAX_FILES_PER_SUBMISSION}-file limit`);
  if (!parts.length) return null;
  const trim = long ? "Trim them in Photos first, or send the rest." : "Remove them, or send the rest.";
  return `${parts.join(", ")}. ${trim}`;
}

/**
 * The in-app camera stops itself at the 60 s limit, but the container can report a few hundredths
 * more (timer lateness). Clamp those so a full-length recording isn't flagged "Too long".
 */
export function recordedDuration(duration: number | undefined, recorded?: boolean): number | undefined {
  if (!recorded || duration === undefined) return duration;
  return duration <= MAX_VIDEO_SECONDS + 0.5 ? Math.min(duration, MAX_VIDEO_SECONDS) : duration;
}

// ---------- store ----------

export type MediaItem = {
  id: string;
  file: File;
  url: string;
  type: MediaType | null;
  mime: string;
  size: number;
  duration?: number;
  width?: number;
  height?: number;
  issue: MediaIssue | null;
  /** True when it came from the in-app camera. */
  recorded?: boolean;
  /** Trim as metadata (videos only), seconds rounded to 0.01; unset = whole clip. */
  trim_start_s?: number;
  trim_end_s?: number;
  /** Who the clip shows (artist picker, added 12 Dec): an id from the festival's artists; unset = not sure. */
  artist_id?: string;
};

/** Item tagged with an artist (or untagged with null). Stored per item so per-clip choice can come later. */
export function withArtist<T extends MediaItem>(it: T, artistId: string | null | undefined): T {
  if ((it.artist_id ?? null) === (artistId || null)) return it;
  return { ...it, artist_id: artistId || undefined };
}

/** The kept part of an item: its trim, or the whole clip. */
export function itemTrim(it: Pick<MediaItem, "duration" | "trim_start_s" | "trim_end_s">): { start: number; end: number } {
  const d = it.duration ?? 0;
  return { start: it.trim_start_s ?? 0, end: it.trim_end_s ?? d };
}

/** Item with a new trim: clamped to the clip (min 0.1 of it), rounded, cleared when it keeps everything. */
export function withTrim<T extends MediaItem>(it: T, trim: { start: number; end: number } | null, moving?: "start" | "end"): T {
  const d = it.duration;
  if (it.type !== "video" || !d || !trim) return { ...it, trim_start_s: undefined, trim_end_s: undefined };
  const c = clampTrim(trim, d, moving);
  const t = { start: roundTrim(c.start), end: roundTrim(Math.min(c.end, d)) };
  if (!isTrimmed(t, d)) return { ...it, trim_start_s: undefined, trim_end_s: undefined };
  return { ...it, trim_start_s: t.start, trim_end_s: t.end };
}

type MediaState = {
  slug: string | null;
  items: MediaItem[];
  processing: boolean;
  /** Clears the selection when switching festivals. */
  selectFestival: (slug: string) => void;
  addFiles: (files: File[]) => Promise<void>;
  addRecorded: (file: File, durationS: number) => Promise<void>;
  remove: (id: string) => void;
  /** Sets (or with null clears) one clip's trim; photos are left alone. */
  setTrim: (id: string, trim: { start: number; end: number } | null, moving?: "start" | "end") => void;
  removeInvalid: () => void;
  /** Hands the items to the uploader without revoking their preview URLs. */
  take: () => MediaItem[];
  clear: () => void;
  /** Current artist choice (null = not sure); clips added later inherit it. Reset when switching festivals. */
  artistId: string | null;
  /** Sets the choice and tags every clip currently selected with it (null clears). */
  setArtist: (artistId: string | null) => void;
};

let seq = 0;
const nextId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;

async function prepare(file: File, extra?: { durationS?: number; recorded?: boolean }): Promise<MediaItem> {
  let mime = normalizeMime(file.type, file.name);
  const type = mediaTypeOf(mime);
  let f = file;
  let width: number | undefined;
  let height: number | undefined;
  if (type === "image") {
    // Re-encoded as JPEG 0.85 only when larger than 2048 px (HEIC stays as-is if undecodable).
    const r = await downscaleImage(file);
    f = r.file;
    width = r.width;
    height = r.height;
    mime = normalizeMime(f.type, f.name);
  }
  const url = URL.createObjectURL(f);
  let duration = extra?.durationS;
  if (type === "video") {
    const m = await measureVideo(url);
    duration = m.duration ?? duration;
    width = m.width;
    height = m.height;
  } else if (type === "image" && (width === undefined || height === undefined)) {
    const m = await measureImage(url);
    width = m.width;
    height = m.height;
  }
  duration = recordedDuration(duration, extra?.recorded);
  return {
    id: nextId(),
    file: f,
    url,
    type,
    mime,
    size: f.size,
    duration,
    width,
    height,
    issue: checkLimits({ mime, size: f.size, duration }),
    recorded: extra?.recorded,
  };
}

export const useMediaStore = create<MediaState>((set, get) => ({
  slug: null,
  items: [],
  processing: false,
  artistId: null,
  selectFestival: (slug) => {
    if (get().slug === slug) return;
    get().clear();
    // Artist ids belong to one festival's line-up.
    set({ slug, artistId: null });
  },
  addFiles: async (files) => {
    if (!files.length) return;
    set({ processing: true });
    try {
      // One at a time: decoding many full-size photos at once can crash an iPhone tab.
      for (const f of files) {
        const item = await prepare(f);
        set((s) => ({ items: [...s.items, withArtist(item, s.artistId)] }));
      }
    } finally {
      set({ processing: false });
    }
  },
  addRecorded: async (file, durationS) => {
    set({ processing: true });
    try {
      const item = await prepare(file, { durationS, recorded: true });
      // MediaRecorder webm often reports no duration; trust the measured hold time.
      if (item.duration === undefined) item.duration = durationS;
      set((s) => ({ items: [...s.items, withArtist(item, s.artistId)] }));
    } finally {
      set({ processing: false });
    }
  },
  remove: (id) => {
    const it = get().items.find((i) => i.id === id);
    if (it) URL.revokeObjectURL(it.url);
    set((s) => ({ items: s.items.filter((i) => i.id !== id) }));
  },
  setTrim: (id, trim, moving) => {
    set((s) => ({ items: s.items.map((i) => (i.id === id && i.type === "video" ? withTrim(i, trim, moving) : i)) }));
  },
  removeInvalid: () => {
    const annotated = applyCountLimit(get().items);
    const bad = new Set(annotated.filter((i) => i.issue).map((i) => i.id));
    get().items.forEach((i) => bad.has(i.id) && URL.revokeObjectURL(i.url));
    set((s) => ({ items: s.items.filter((i) => !bad.has(i.id)) }));
  },
  take: () => {
    const items = get().items;
    set({ items: [] });
    return items;
  },
  clear: () => {
    get().items.forEach((i) => URL.revokeObjectURL(i.url));
    set({ items: [] });
  },
  setArtist: (artistId) => {
    set((s) => ({ artistId, items: s.items.map((i) => withArtist(i, artistId)) }));
  },
}));
