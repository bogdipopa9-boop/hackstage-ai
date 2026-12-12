import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/client/safe-next";
import { findCity, searchCities } from "@/lib/client/cities";
import {
  ALL_DAYS,
  STEPS,
  buildJobRequest,
  canAdvance,
  currentStep,
  dayOptions,
  initialWizard,
  summaryRows,
  videoTitle,
  wizardReducer,
  type WizardAction,
  type WizardState,
} from "@/lib/client/video-wizard";
import {
  creditedNames,
  isUnfinished,
  jobFormatLine,
  jobRowState,
  jobTitle,
  shortError,
  stopsPolling,
} from "@/lib/client/job-status";
import {
  EMPTY_STATS,
  applyStatusChange,
  filterToQuery,
  matchesFilter,
  summarizeMedia,
} from "@/lib/client/media-filter";
import { colorSourceLabel, siteHost, themeWithColor } from "@/lib/client/theme-edit";
import { videoFileName, withDownload } from "@/lib/client/share";
import { DEFAULT_THEME } from "@/lib/theme/schema";
import { listingBody, listingPatch, normalizeWebsite, validateListing, EMPTY_LISTING } from "@/lib/client/listing";
import { SETUP_STEP_COUNT, setupDone, setupItems, setupStuck } from "@/lib/client/setup-steps";
import { parseTab, phoneTabFor } from "@/lib/client/dashboard-tabs";
import { displayLink, qrMatrix, qrPath } from "@/lib/client/qr";
import { featuredJob, pollIds, type JobWithOutputs } from "@/lib/client/video-jobs";
import { LINK_REFRESH_MS, linksStale } from "@/lib/client/fresh-links";

const run = (actions: WizardAction[], start: WizardState = initialWizard()) => actions.reduce(wizardReducer, start);

describe("safeNext", () => {
  it("keeps same-origin relative paths", () => {
    expect(safeNext("/org")).toBe("/org");
    expect(safeNext("/org/festivals/abc?tab=theme#x")).toBe("/org/festivals/abc?tab=theme#x");
  });
  it("falls back for empty, absolute, protocol-relative and tricky values", () => {
    expect(safeNext(null)).toBe("/org");
    expect(safeNext("")).toBe("/org");
    expect(safeNext("https://evil.example/org")).toBe("/org");
    expect(safeNext("//evil.example")).toBe("/org");
    expect(safeNext("/\\evil.example")).toBe("/org");
    expect(safeNext("/\t/evil.example")).toBe("/org");
    expect(safeNext("javascript:alert(1)")).toBe("/org");
    expect(safeNext("org")).toBe("/org");
  });
  it("rejects paths that normalise to another host", () => {
    expect(safeNext("/..//evil.com")).toBe("/org");
    expect(safeNext("/.//evil.com")).toBe("/org");
    expect(safeNext("/a/../..//evil.com/x")).toBe("/org");
    expect(safeNext("/\\evil.com")).toBe("/org");
    // Encoded slashes stay encoded, so the path stays on this site.
    expect(safeNext("/%2F%2Fevil.com")).toBe("/%2F%2Fevil.com");
    expect(new URL(safeNext("/%2F%2Fevil.com"), "https://crowdcut.app").origin).toBe("https://crowdcut.app");
  });
  it("normalises harmless dot-segments and keeps normal paths", () => {
    expect(safeNext("/./org")).toBe("/org");
    expect(safeNext("/org/festivals/123?tab=videos")).toBe("/org/festivals/123?tab=videos");
    expect(safeNext("/")).toBe("/");
  });
  it("uses the given fallback", () => {
    expect(safeNext("https://x.y", "/")).toBe("/");
  });
});

describe("city picker", () => {
  it("finds cities ignoring case, diacritics and dashes", () => {
    expect(findCity("Costinești")?.lat).toBeCloseTo(43.95, 1);
    expect(findCity("costinesti")?.name).toBe("Costinești");
    expect(findCity("cluj napoca")?.name).toBe("Cluj-Napoca");
    expect(findCity("  CONSTANTA ")?.name).toBe("Constanța");
    expect(findCity("Bontida")?.name).toBe("Bonțida");
    expect(findCity("Atlantis")).toBeNull();
    expect(findCity("")).toBeNull();
  });
  it("searches with prefix matches first", () => {
    const names = searchCities("ra").map((c) => c.name);
    expect(names[0]).toBe("Râșnov");
    expect(searchCities("").length).toBeGreaterThan(10);
    expect(searchCities("zzz")).toEqual([]);
  });
  it("covers the festival cities from the brief", () => {
    for (const c of ["Cluj-Napoca", "Bucharest", "Constanța", "Timișoara", "Iași", "Brașov", "Sibiu", "Oradea", "Mamaia", "Costinești", "Bonțida", "Râșnov"]) {
      expect(findCity(c), c).not.toBeNull();
    }
  });
});

describe("new video wizard", () => {
  it("has six steps in spec order", () => {
    expect(STEPS).toEqual(["format", "days", "length", "vibe", "extras", "summary"]);
    const s = run([{ type: "next" }, { type: "next" }, { type: "next" }, { type: "next" }, { type: "next" }, { type: "next" }]);
    expect(currentStep(s)).toBe("summary");
    expect(s.step).toBe(5);
    expect(currentStep(run([{ type: "back" }]))).toBe("format");
    expect(currentStep(run([{ type: "next" }, { type: "back" }]))).toBe("format");
  });
  it("defaults: reel, all days, 30 s, hype, credits on", () => {
    const s = initialWizard();
    expect(s).toMatchObject({ step: 0, format: "reel", days: [ALL_DAYS], lengthS: 30, vibe: "hype" });
    expect(s.extras.credits).toBe(true);
  });
  it("switches lengths with the format", () => {
    const after = run([{ type: "format", format: "aftermovie" }]);
    expect(after.lengthS).toBe(120);
    expect(run([{ type: "length", lengthS: 15 }], after).lengthS).toBe(120); // not offered for aftermovies
    const back = run([{ type: "format", format: "teaser" }], after);
    expect(back.lengthS).toBe(30);
    expect(run([{ type: "length", lengthS: 60 }, { type: "format", format: "teaser" }]).lengthS).toBe(60);
  });
  it("days: All is exclusive and an empty choice blocks Next", () => {
    let s = run([{ type: "next" }]);
    s = run([{ type: "day", day: "day-1" }], s);
    expect(s.days).toEqual(["day-1"]);
    s = run([{ type: "day", day: "day-3" }], s);
    expect(s.days).toEqual(["day-1", "day-3"]);
    s = run([{ type: "day", day: ALL_DAYS }], s);
    expect(s.days).toEqual([ALL_DAYS]);
    s = run([{ type: "day", day: ALL_DAYS }], s);
    expect(s.days).toEqual([]);
    expect(canAdvance(s)).toBe(false);
    expect(run([{ type: "next" }], s).step).toBe(1);
  });
  it("toggles extras", () => {
    const s = run([{ type: "extra", extra: "credits" }, { type: "extra", extra: "captions" }]);
    expect(s.extras).toEqual({ captions: true, credits: false, logo: true });
  });
  it("builds the job body with the answers as options", () => {
    const s = run([
      { type: "format", format: "teaser" },
      { type: "day", day: "day-2" },
      { type: "day", day: "day-1" },
      { type: "length", lengthS: 15 },
      { type: "vibe", vibe: "emotional" },
      { type: "extra", extra: "captions" },
    ]);
    expect(buildJobRequest(s)).toEqual({
      kind: "reel",
      options: {
        title: "Day 1 + 2 teaser",
        format: "teaser",
        aspect: "9:16",
        days: ["day-2", "day-1"],
        length_s: 15,
        vibe: "emotional",
        captions: true,
        credits: true,
        logo: true,
      },
    });
    const a = buildJobRequest(run([{ type: "format", format: "aftermovie" }]));
    expect(a.kind).toBe("aftermovie");
    expect(a.options).toMatchObject({ title: "Aftermovie", aspect: "16:9", length_s: 120, days: ["all"] });
  });
  it("titles and summary rows", () => {
    expect(videoTitle({ format: "reel", days: ["day-1"] })).toBe("Day 1 reel");
    expect(videoTitle({ format: "reel", days: [ALL_DAYS] })).toBe("Reel");
    expect(summaryRows(initialWizard())).toEqual([
      { k: "Format", v: "Reel 9:16" },
      { k: "Days", v: "All days" },
      { k: "Length", v: "30 s" },
      { k: "Vibe", v: "Hype" },
      { k: "Extras", v: "Credits roll, Festival logo" },
    ]);
  });
  it("day options follow the festival dates", () => {
    const d = dayOptions("2027-07-07", "2027-07-09");
    expect(d.map((x) => x.label)).toEqual(["Day 1", "Day 2", "Day 3", "All days"]);
    expect(d[0].sub).toBe("Wed 7 Jul");
    expect(dayOptions("2027-07-07", "2027-07-07")).toHaveLength(2);
    expect(dayOptions("2027-07-01", "2027-07-30")).toHaveLength(8);
  });
});

describe("job status rows", () => {
  const job = (o: Partial<Parameters<typeof jobRowState>[0]>) => ({
    status: "queued" as const,
    progress: null,
    error: null,
    kind: "reel" as const,
    options: null,
    outputs: [],
    ...o,
  });
  it("waiting while queued or sent", () => {
    expect(jobRowState(job({ status: "queued" }))).toEqual({ kind: "waiting", label: "Waiting for the editor", progress: null, action: null });
    expect(jobRowState(job({ status: "sent" })).kind).toBe("waiting");
  });
  it("editing with progress", () => {
    expect(jobRowState(job({ status: "processing", progress: 62 }))).toEqual({ kind: "editing", label: "Editing · 62%", progress: 62, action: null });
    const start = jobRowState(job({ status: "processing", progress: null }));
    expect(start.label).toBe("Editing · picking the best clips");
    expect(start.progress).toBeGreaterThan(0);
    expect(jobRowState(job({ status: "processing", progress: 140 })).progress).toBe(100);
  });
  it("ready with download only when there is an output", () => {
    expect(jobRowState(job({ status: "done", outputs: [{ duration_s: 45 }] }))).toEqual({ kind: "ready", label: "Ready", progress: null, action: "download" });
    expect(jobRowState(job({ status: "done", outputs: [] })).action).toBeNull();
  });
  it("failed with retry and a short reason", () => {
    expect(jobRowState(job({ status: "failed", error: "The editor timed out. Try again later." }))).toEqual({
      kind: "failed",
      label: "Failed · the editor timed out",
      progress: null,
      action: "retry",
    });
    expect(shortError(null)).toBe("something went wrong");
    expect(shortError("x".repeat(200)).length).toBe(78);
  });
  it("unfinished = not done/failed", () => {
    expect(["queued", "sent", "processing"].every((s) => isUnfinished(s as never))).toBe(true);
    expect(isUnfinished("done")).toBe(false);
    expect(isUnfinished("failed")).toBe(false);
  });
  it("stops polling a job on a lasting 4xx only", () => {
    expect([400, 401, 403, 404].every(stopsPolling)).toBe(true);
    expect([408, 429, 500, 502, 503].some(stopsPolling)).toBe(false);
    const jobs = [
      { id: "a", status: "processing" as const },
      { id: "b", status: "sent" as const },
      { id: "c", status: "done" as const },
    ];
    expect(pollIds(jobs, [])).toEqual(["a", "b"]);
    expect(pollIds(jobs, ["b"])).toEqual(["a"]);
  });
  it("reloads signed links before they expire", () => {
    expect(LINK_REFRESH_MS).toBeLessThan(60 * 60 * 1000);
    expect(linksStale(0, Date.now())).toBe(false);
    expect(linksStale(1_000, 1_000 + LINK_REFRESH_MS - 1)).toBe(false);
    expect(linksStale(1_000, 1_000 + LINK_REFRESH_MS)).toBe(true);
  });
  it("titles, format line and credited names", () => {
    expect(jobTitle({ kind: "aftermovie", options: null })).toBe("Aftermovie");
    expect(jobTitle({ kind: "reel", options: { title: "Day 1 reel" } })).toBe("Day 1 reel");
    expect(jobFormatLine(job({ status: "done", options: { aspect: "9:16" }, outputs: [{ duration_s: 45 }] }))).toBe("Vertical 9:16 · 0:45");
    expect(jobFormatLine(job({ kind: "aftermovie", options: { length_s: 120, vibe: "chill" } }))).toBe("Horizontal 16:9 · 2 min · Chill");
    expect(creditedNames(["Alex M.", "Andrei P.", null, "Maria D.", "Vlad", "Ana"])).toBe("Alex M., Andrei P., Maria D. and 2 more");
    expect(creditedNames(["Alex"])).toBe("Alex");
    expect(creditedNames([])).toBe("");
  });
});

describe("media inbox filters", () => {
  it("maps chips to query params", () => {
    expect(filterToQuery("all")).toBe("status=uploaded");
    expect(filterToQuery("videos")).toBe("status=uploaded&type=video");
    expect(filterToQuery("photos")).toBe("status=uploaded&type=image");
    expect(filterToQuery("hidden")).toBe("status=hidden");
    expect(filterToQuery("videos", "abc")).toBe("status=uploaded&type=video&cursor=abc");
  });
  it("matches items to chips", () => {
    expect(matchesFilter({ type: "video", status: "uploaded" }, "all")).toBe(true);
    expect(matchesFilter({ type: "video", status: "hidden" }, "all")).toBe(false);
    expect(matchesFilter({ type: "image", status: "uploaded" }, "videos")).toBe(false);
    expect(matchesFilter({ type: "image", status: "hidden" }, "hidden")).toBe(true);
  });
  it("summarizes header counts", () => {
    const rows = [
      { type: "video" as const, status: "uploaded" as const, contributor_id: "a", created_at: "2026-12-12T10:00:00Z" },
      { type: "image" as const, status: "uploaded" as const, contributor_id: "a", created_at: "2026-12-11T10:00:00Z" },
      { type: "video" as const, status: "hidden" as const, contributor_id: "b", created_at: "2026-12-12T10:00:00Z" },
      { type: "video" as const, status: "pending_upload" as const, contributor_id: "c", created_at: "2026-12-12T10:00:00Z" },
      { type: "video" as const, status: "approved" as const, contributor_id: "d", created_at: "2026-12-12T11:00:00Z" },
    ];
    expect(summarizeMedia(rows, "2026-12-12")).toEqual({ total: 3, contributors: 2, newToday: 2, videos: 2, photos: 1, hidden: 1 });
    expect(summarizeMedia([], "2026-12-12")).toEqual(EMPTY_STATS);
  });
  it("updates counts on hide and unhide", () => {
    const s = { total: 3, contributors: 2, newToday: 1, videos: 2, photos: 1, hidden: 0 };
    const hidden = applyStatusChange(s, "video", "uploaded", "hidden");
    expect(hidden).toEqual({ ...s, total: 2, videos: 1, hidden: 1 });
    expect(applyStatusChange(hidden, "video", "hidden", "uploaded")).toEqual(s);
    expect(applyStatusChange(s, "image", "uploaded", "uploaded")).toBe(s);
  });
});

describe("theme tab and share helpers", () => {
  it("the organizer's colour replaces the accent and keeps the scraped logo", () => {
    const stored = { version: 3, colors: { primary: "#FFFFFF" }, logoUrl: "https://site/logo.png", colorSource: "default" };
    expect(themeWithColor(stored, "#0f0")).toEqual({ version: 3, colors: { primary: "#00FF00" }, logoUrl: "https://site/logo.png", colorSource: "manual" });
    expect(themeWithColor(stored, "rgb(241, 255, 85)")?.colors.primary).toBe("#F1FF55");
    // An old v2 row is upgraded to v3, its extra keys dropped.
    expect(themeWithColor({ version: 2, colors: { primary: "#123456", background: "#000" }, fonts: {} }, "#F1FF00")).toEqual({
      version: 3,
      colors: { primary: "#F1FF00" },
      colorSource: "manual",
    });
    // No stored theme: starts from the default.
    expect(themeWithColor(null, "#00FF00")).toEqual({ ...DEFAULT_THEME, colors: { primary: "#00FF00" }, colorSource: "manual" });
    expect(themeWithColor(stored, "not a colour")).toBeNull();
  });
  it("says where the colour came from", () => {
    const t = (colorSource?: string) => ({ colors: { primary: "#00FF00" }, ...(colorSource ? { colorSource } : {}) }) as Parameters<typeof colorSourceLabel>[0];
    for (const s of ["theme-color", "css-var", "branding", "css"]) expect(colorSourceLabel(t(s), "x.ro")).toBe("From x.ro");
    expect(colorSourceLabel(t("llm"), "x.ro")).toBe("Picked from x.ro's look");
    expect(colorSourceLabel(t("manual"), "x.ro")).toBe("Your colour");
    expect(colorSourceLabel(t("default"), "x.ro")).toBe("No colour found on x.ro: CrowdCut's default");
    expect(colorSourceLabel(t(), "x.ro")).toBe("From x.ro");
    expect(colorSourceLabel(null, "x.ro")).toBe("CrowdCut's default");
  });
  it("site host and file names", () => {
    expect(siteHost("https://www.beach-please.ro/lineup")).toBe("beach-please.ro");
    expect(videoFileName("Beach, Please!", "Day 1 reel")).toBe("beach-please-day-1-reel.mp4");
    expect(withDownload("https://x.supabase.co/storage/v1/object/sign/outputs/a.mp4?token=t", "a.mp4")).toBe(
      "https://x.supabase.co/storage/v1/object/sign/outputs/a.mp4?token=t&download=a.mp4",
    );
  });
});


describe("listing form", () => {
  const draft = {
    ...EMPTY_LISTING,
    name: " Beach, Please! ",
    website_url: "beach-please.ro",
    city: "costinesti",
    starts_on: "2027-07-07",
    ends_on: "2027-07-11",
  };
  it("normalizes the website", () => {
    expect(normalizeWebsite("beach-please.ro")).toBe("https://beach-please.ro/");
    expect(normalizeWebsite("http://x.ro/a")).toBe("http://x.ro/a");
    expect(normalizeWebsite("localhost")).toBeNull();
    expect(normalizeWebsite("")).toBeNull();
  });
  it("validates required fields and date order", () => {
    expect(validateListing(draft)).toEqual({});
    const e = validateListing({ ...EMPTY_LISTING, starts_on: "2027-07-07", ends_on: "2027-07-01" });
    expect(Object.keys(e).sort()).toEqual(["city", "ends_on", "name", "website_url"]);
    expect(e.ends_on).toBe("Ends before it starts.");
  });
  it("builds the create body with coordinates from the city list", () => {
    expect(listingBody({ ...draft, cover_path: "org-uploads/u/c.jpg" })).toEqual({
      name: "Beach, Please!",
      website_url: "https://beach-please.ro/",
      city: "Costinești",
      starts_on: "2027-07-07",
      ends_on: "2027-07-11",
      cover_path: "org-uploads/u/c.jpg",
      lat: 43.9483,
      lng: 28.6347,
    });
    const unknown = listingBody({ ...draft, city: "Atlantis" });
    expect(unknown.city).toBe("Atlantis");
    expect(unknown.lat).toBeUndefined();
  });
  it("edit body: coordinates only change with the city", () => {
    // Same city (any spelling): stored lat/lng stay untouched (they may be the exact site).
    const same = listingPatch(draft, "Costinești");
    expect(same.city).toBe("Costinești");
    expect("lat" in same || "lng" in same).toBe(false);
    // New listed city: its coordinates.
    const moved = listingPatch({ ...draft, city: "cluj napoca" }, "Costinești");
    expect(moved).toMatchObject({ city: "Cluj-Napoca", lat: 46.7712, lng: 23.6236 });
    // New unlisted city: the old pin is cleared.
    const away = listingPatch({ ...draft, city: "Atlantis" }, "Costinești");
    expect(away).toMatchObject({ city: "Atlantis", lat: null, lng: null });
    // Unknown previous city: treated as a change.
    expect(listingPatch({ ...draft, city: "Atlantis" })).toMatchObject({ lat: null, lng: null });
  });
});

describe("setup checklist", () => {
  it("ticks on a timer while generating, never finishing early", () => {
    expect(setupDone("generating", 0)).toBe(0);
    expect(setupDone("generating", 3)).toBe(1);
    expect(setupDone("generating", 100)).toBe(SETUP_STEP_COUNT - 1);
    expect(setupDone("none", 4)).toBe(2);
    expect(setupDone("ready", 0)).toBe(SETUP_STEP_COUNT);
    expect(setupDone("failed", 9)).toBe(0);
  });
  it("offers to start again when the build never starts or runs too long", () => {
    // 1.2 s ticks: "none" after ~14 s, "generating" after 90 s (a run killed by the time limit).
    expect(setupStuck("none", 11)).toBe(false);
    expect(setupStuck("none", 12)).toBe(true);
    expect(setupStuck("generating", 12)).toBe(false);
    expect(setupStuck("generating", 74)).toBe(false);
    expect(setupStuck("generating", 75)).toBe(true);
    expect(setupStuck("ready", 500)).toBe(false);
    expect(setupStuck("failed", 500)).toBe(false);
  });
  it("shows the logo and colour once the theme exists", () => {
    const before = setupItems("https://beach-please.ro", null);
    expect(before.map((i) => i.title)).toEqual(["Reading beach-please.ro", "Your logo", "Your colour", "Building your festival page"]);
    expect(before[1].detail).toBe("Header logo, app icon");
    expect(before[2].detail).toBe("Picking from your site");
    const scraped = { version: 3, colors: { primary: "#00FF00" }, logoUrl: "https://beach-please.ro/logo.svg" };
    const items = setupItems("https://www.beach-please.ro", scraped);
    expect(items[1].detail).toBe("Logo from beach-please.ro");
    expect(items[2].detail).toBe("Accent #00FF00");
    expect(setupItems("https://x.ro", scraped, "https://s/up.png")[1].detail).toBe("Using your uploaded logo");
    expect(setupItems("https://x.ro", DEFAULT_THEME)[1].detail).toBe("No logo found: your name is shown");
    expect(items).toHaveLength(SETUP_STEP_COUNT);
  });
});

describe("dashboard tabs, QR and featured video", () => {
  it("parses ?tab= and maps Listing to Settings on the phone", () => {
    expect(parseTab("theme")).toBe("theme");
    expect(parseTab("nope")).toBe("videos");
    expect(parseTab(undefined)).toBe("videos");
    expect(parseTab(["inbox"])).toBe("videos");
    expect(phoneTabFor("listing")).toBe("account");
    expect(phoneTabFor("inbox")).toBe("inbox");
  });
  it("builds a QR path for the festival link", () => {
    const m = qrMatrix("https://crowdcut.app/f/beach-please");
    expect(m.size).toBeGreaterThanOrEqual(21);
    expect(m.dark(0, 0)).toBe(true); // finder pattern corner
    expect(qrPath(m).startsWith("M")).toBe(true);
    expect(displayLink("https://crowdcut.app/f/beach-please")).toBe("crowdcut.app/f/beach-please");
  });
  it("features the newest finished job that has an output", () => {
    const j = (id: string, status: JobWithOutputs["status"], outputs: number) =>
      ({ id, status, outputs: Array.from({ length: outputs }, () => ({})) }) as unknown as JobWithOutputs;
    expect(featuredJob([j("a", "processing", 0), j("b", "done", 0), j("c", "done", 1), j("d", "done", 1)])?.id).toBe("c");
    expect(featuredJob([j("a", "failed", 0)])).toBeNull();
  });
});
