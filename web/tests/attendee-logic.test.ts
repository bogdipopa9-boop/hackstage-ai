import { describe, expect, it } from "vitest";
import {
  closestFestival,
  distanceKm,
  filterFestivals,
  formatDateRange,
  formatDistance,
  landingLayout,
  nearbyCity,
  type LandingFestival,
} from "@/lib/client/landing";
import { fitLongEdge, jpegName } from "@/lib/client/downscale";
import {
  applyCountLimit,
  checkLimits,
  issueSummary,
  itemTrim,
  mediaTypeOf,
  normalizeMime,
  useMediaStore,
  type MediaIssue,
  type MediaItem,
} from "@/lib/client/media-store";
import { thumbnailTimes } from "@/lib/client/thumbnails";
import { overallProgress, runQueue } from "@/lib/client/upload-queue";
import { formatDuration, formatTenths } from "@/lib/client/format";
import { festivalVars, isSquareTheme, parseTheme } from "@/lib/theme/v2";
import { DEFAULT_THEME } from "@/lib/theme/schema";

const MB = 1024 * 1024;

const fest = (o: Partial<LandingFestival> & { slug: string }): LandingFestival => ({
  name: o.slug,
  city: "X",
  starts_on: "2027-07-01",
  ends_on: "2027-07-03",
  lat: null,
  lng: null,
  ...o,
});

const BUCHAREST = { lat: 44.4268, lng: 26.1025 };
const beach = fest({ slug: "beach", name: "Beach, Please!", city: "Costinești", lat: 43.95, lng: 28.633, starts_on: "2027-07-07" });
const untold = fest({ slug: "untold", name: "Untold", city: "Cluj-Napoca", lat: 46.7712, lng: 23.6236, starts_on: "2027-08-05" });
const castle = fest({ slug: "castle", name: "Electric Castle", city: "Bonțida", lat: 46.913, lng: 23.807, starts_on: "2027-07-14" });
const nowhere = fest({ slug: "nowhere", name: "Nowhere Fest", city: "Bucharest", starts_on: "2027-06-01" });

describe("landing helpers", () => {
  it("computes great-circle distance", () => {
    expect(distanceKm(BUCHAREST, BUCHAREST)).toBe(0);
    const d = distanceKm(BUCHAREST, { lat: 46.7712, lng: 23.6236 }); // Cluj
    expect(d).toBeGreaterThan(320);
    expect(d).toBeLessThan(335);
  });

  it("formats distances", () => {
    expect(formatDistance(2.43)).toBe("2.4 km");
    expect(formatDistance(38.6)).toBe("39 km");
    expect(formatDistance(0.8)).toBe("800 m");
  });

  it("picks the closest festival with coordinates", () => {
    const near = closestFestival([untold, beach, nowhere, castle], { lat: 46.8, lng: 23.7 });
    expect(near?.festival.slug).toBe("untold");
    expect(closestFestival([nowhere], BUCHAREST)).toBeNull();
  });

  it("formats date ranges like 10–13 Jul", () => {
    expect(formatDateRange("2027-07-10", "2027-07-13")).toBe("10–13 Jul");
    expect(formatDateRange("2027-07-30", "2027-08-02")).toBe("30 Jul – 2 Aug");
    expect(formatDateRange("2027-07-10", "2027-07-10")).toBe("10 Jul");
    expect(formatDateRange("2027-12-30", "2028-01-02")).toBe("30 Dec 2027 – 2 Jan 2028");
  });

  it("filters by name and city, ignoring case and diacritics", () => {
    const list = [beach, untold, castle];
    expect(filterFestivals(list, "costinesti").map((f) => f.slug)).toEqual(["beach"]);
    expect(filterFestivals(list, "BONȚ").map((f) => f.slug)).toEqual(["castle"]);
    expect(filterFestivals(list, "  ")).toHaveLength(3);
    expect(filterFestivals(list, "tomorrowland")).toEqual([]);
  });

  it("expands the closest festival with a distance when located", () => {
    const l = landingLayout([nowhere, beach, castle, untold], { query: "", position: { lat: 46.9, lng: 23.8 } });
    expect(l.expanded?.slug).toBe("castle");
    expect(l.distanceKm).not.toBeNull();
    expect(l.rest.map((f) => f.slug)).toEqual(["nowhere", "beach", "untold"]);
  });

  it("expands the soonest festival without a distance when location is unknown", () => {
    const l = landingLayout([beach, castle, nowhere], { query: "", position: null });
    expect(l.expanded?.slug).toBe("nowhere");
    expect(l.distanceKm).toBeNull();
  });

  it("expands nothing while searching", () => {
    const l = landingLayout([beach, untold], { query: "un", position: BUCHAREST });
    expect(l.expanded).toBeNull();
    expect(l.rest.map((f) => f.slug)).toEqual(["untold"]);
  });

  it("shows a nearby city only within range", () => {
    expect(nearbyCity([untold], { lat: 46.77, lng: 23.6 })).toBe("Cluj-Napoca");
    expect(nearbyCity([untold], BUCHAREST)).toBeNull();
    expect(nearbyCity([untold], null)).toBeNull();
  });
});

describe("media limit checks", () => {
  it("normalizes mime types and falls back to the extension", () => {
    expect(normalizeMime("video/webm;codecs=vp9,opus", "a.webm")).toBe("video/webm");
    expect(normalizeMime("", "IMG_0001.HEIC")).toBe("image/heic");
    expect(normalizeMime("image/heif", "x")).toBe("image/heic");
    expect(normalizeMime("", "clip.MOV")).toBe("video/quicktime");
    expect(mediaTypeOf("video/mp4")).toBe("video");
    expect(mediaTypeOf("application/pdf")).toBeNull();
  });

  it("accepts files within the limits", () => {
    expect(checkLimits({ mime: "video/mp4", size: 40 * MB, duration: 59.9 })).toBeNull();
    expect(checkLimits({ mime: "video/quicktime", size: 200 * MB, duration: 60 })).toBeNull();
    expect(checkLimits({ mime: "image/heic", size: 3 * MB })).toBeNull();
  });

  it("flags videos that are too long or too big", () => {
    expect(checkLimits({ mime: "video/mp4", size: 10 * MB, duration: 65 })).toBe("too_long");
    expect(checkLimits({ mime: "video/mp4", size: 10 * MB, duration: 60.2 })).toBe("too_long");
    expect(checkLimits({ mime: "video/mp4", size: 201 * MB, duration: 10 })).toBe("too_big");
    expect(checkLimits({ mime: "image/jpeg", size: 21 * MB })).toBe("too_big");
  });

  it("flags unsupported types", () => {
    expect(checkLimits({ mime: "video/x-msvideo", size: 1 })).toBe("bad_type");
    expect(checkLimits({ mime: "image/gif", size: 1 })).toBe("bad_type");
    expect(checkLimits({ mime: "", size: 1 })).toBe("bad_type");
  });

  it("caps valid files at 20 per submission", () => {
    const items = Array.from({ length: 22 }, (_, i) => ({ id: i, issue: (i === 0 ? "too_long" : null) as MediaIssue | null }));
    const out = applyCountLimit(items);
    expect(out.filter((i) => i.issue === "too_many").map((i) => i.id)).toEqual([21]);
    expect(out[0].issue).toBe("too_long");
  });

  it("summarizes the over-limit state", () => {
    expect(issueSummary([{ issue: null }])).toBeNull();
    expect(issueSummary([{ issue: "too_long" }, { issue: "too_long" }, { issue: null }])).toBe(
      "2 clips are over 60 seconds. Trim them in Photos first, or send the rest.",
    );
  });
});

describe("downscale math", () => {
  it("scales the long edge to 2048 keeping the aspect ratio", () => {
    expect(fitLongEdge(4032, 3024)).toEqual({ width: 2048, height: 1536 });
    expect(fitLongEdge(3024, 4032)).toEqual({ width: 1536, height: 2048 });
    expect(fitLongEdge(6000, 1000)).toEqual({ width: 2048, height: 341 });
  });

  it("skips images that are already small enough", () => {
    expect(fitLongEdge(2048, 1536)).toBeNull();
    expect(fitLongEdge(1200, 900)).toBeNull();
    expect(fitLongEdge(0, 0)).toBeNull();
  });

  it("renames to .jpg", () => {
    expect(jpegName("IMG_1.HEIC")).toBe("IMG_1.jpg");
    expect(jpegName("noext")).toBe("noext.jpg");
  });
});

describe("upload queue", () => {
  const noDelay = async () => {};

  it("never runs more than 3 uploads at once and finishes all", async () => {
    let active = 0;
    let peak = 0;
    const upload = async (_t: number, onProgress: (p: number) => void) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      onProgress(0.5);
      await new Promise((r) => setTimeout(r, 5));
      active--;
    };
    const states = await runQueue([1, 2, 3, 4, 5, 6, 7], { upload, delay: noDelay });
    expect(peak).toBe(3);
    expect(states.every((s) => s.status === "done" && s.progress === 1)).toBe(true);
  });

  it("retries a failing file twice, then marks it failed", async () => {
    const calls: Record<string, number> = {};
    const upload = async (t: string) => {
      calls[t] = (calls[t] ?? 0) + 1;
      if (t === "bad") throw new Error("boom");
    };
    const states = await runQueue(["ok", "bad"], { upload, delay: noDelay });
    expect(calls).toEqual({ ok: 1, bad: 3 });
    expect(states[0].status).toBe("done");
    expect(states[1]).toMatchObject({ status: "failed", failures: 3, error: "boom" });
  });

  it("succeeds when a retry works", async () => {
    let n = 0;
    const upload = async () => {
      if (++n < 3) throw new Error("flaky");
    };
    const [s] = await runQueue(["a"], { upload, delay: noDelay });
    expect(s.status).toBe("done");
    expect(n).toBe(3);
  });

  it("waits for the network instead of spending retries while offline", async () => {
    let online = false;
    let attempts = 0;
    const seen: string[] = [];
    const upload = async () => {
      attempts++;
      if (attempts <= 4) {
        online = false; // connection drops during the upload
        throw new Error("network");
      }
    };
    const states = await runQueue(["a"], {
      upload,
      delay: noDelay,
      isOnline: () => online,
      waitOnline: async () => {
        online = true;
      },
      onChange: (_i, s) => seen.push(s.status),
    });
    expect(states[0].status).toBe("done");
    expect(states[0].failures).toBe(0);
    expect(seen).toContain("waiting");
  });

  it("weights overall progress by size", () => {
    expect(overallProgress([])).toBe(0);
    expect(overallProgress([{ size: 300, progress: 1 }, { size: 100, progress: 0 }])).toBeCloseTo(0.75);
  });
});

describe("formatting and v2 theme mapping", () => {
  it("formats durations", () => {
    expect(formatDuration(18.4)).toBe("0:18");
    expect(formatDuration(125)).toBe("2:05");
    expect(formatDuration(Infinity)).toBe("0:00");
  });

  it("maps button radius to v2 corners and keeps neutral fonts for no theme", () => {
    const square = { ...DEFAULT_THEME, button: { ...DEFAULT_THEME.button, radius: "0px" } };
    expect(isSquareTheme(square)).toBe(true);
    expect(festivalVars(square)["--v2-radius"]).toBe("0px");
    expect(festivalVars(square)["--v2-pill"]).toBe("0px");
    expect(festivalVars(DEFAULT_THEME)["--v2-radius"]).toBe("20px");
    expect(festivalVars(null)["--font-body"]).toContain("--font-space-grotesk");
    expect(festivalVars(DEFAULT_THEME)["--c-primary"]).toBe("#FFFFFF");
    expect(parseTheme({ nope: true })).toBeNull();
    expect(parseTheme(DEFAULT_THEME)).not.toBeNull();
  });
});

describe("trim per clip in the media store", () => {
  const item = (id: string, o: Partial<MediaItem> = {}): MediaItem => ({
    id,
    file: new File([], `${id}.mp4`),
    url: `blob:${id}`,
    type: "video",
    mime: "video/mp4",
    size: 1000,
    duration: 10,
    issue: null,
    ...o,
  });

  it("keeps a separate, rounded trim for each clip", () => {
    useMediaStore.setState({ items: [item("a"), item("b", { duration: 6.9 })] });
    const { setTrim } = useMediaStore.getState();
    setTrim("a", { start: 1.234, end: 7.891 });
    setTrim("b", { start: 0, end: 3.456 });
    const [a, b] = useMediaStore.getState().items;
    expect([a.trim_start_s, a.trim_end_s]).toEqual([1.23, 7.89]);
    expect([b.trim_start_s, b.trim_end_s]).toEqual([0, 3.46]);
    expect(itemTrim(a)).toEqual({ start: 1.23, end: 7.89 });
  });

  it("clamps to the clip with a minimum of 0.1 of it, and clears a full-length or null trim", () => {
    useMediaStore.setState({ items: [item("a")] });
    const { setTrim } = useMediaStore.getState();
    setTrim("a", { start: 4, end: 4.2 }, "end");
    expect(itemTrim(useMediaStore.getState().items[0])).toEqual({ start: 4, end: 5 });
    setTrim("a", { start: -3, end: 12 });
    expect(useMediaStore.getState().items[0].trim_start_s).toBeUndefined();
    expect(itemTrim(useMediaStore.getState().items[0])).toEqual({ start: 0, end: 10 });
    setTrim("a", { start: 2, end: 5 });
    setTrim("a", null);
    expect(useMediaStore.getState().items[0].trim_end_s).toBeUndefined();
  });

  it("never trims photos or clips without a duration", () => {
    useMediaStore.setState({
      items: [item("p", { type: "image", mime: "image/jpeg", duration: undefined }), item("v", { duration: undefined })],
    });
    useMediaStore.getState().setTrim("p", { start: 0, end: 1 });
    useMediaStore.getState().setTrim("v", { start: 1, end: 2 });
    for (const it of useMediaStore.getState().items) expect(it.trim_start_s).toBeUndefined();
    useMediaStore.setState({ items: [] });
  });
});

describe("thumbnail times and trim tooltip", () => {
  it("spreads frames evenly, one in the middle of each slice", () => {
    expect(thumbnailTimes(10)).toEqual([0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5, 9.5]);
    expect(thumbnailTimes(6, 3)).toEqual([1, 3, 5]);
    expect(thumbnailTimes(0)).toEqual([]);
    expect(thumbnailTimes(Infinity)).toEqual([]);
    const t = thumbnailTimes(60);
    expect(t).toHaveLength(10);
    expect(Math.max(...t)).toBeLessThan(60);
  });

  it("formats the tooltip in tenths", () => {
    expect(formatTenths(1.27)).toBe("0:01.2");
    expect(formatTenths(65.4)).toBe("1:05.4");
    expect(formatTenths(6.9)).toBe("0:06.9");
    expect(formatTenths(-1)).toBe("0:00.0");
  });
});
