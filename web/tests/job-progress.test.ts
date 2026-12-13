import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { JobStatus } from "@/lib/types/db";
import type { JobWithOutputs } from "@/lib/client/video-jobs";
import {
  displayedProgress,
  elapsedSince,
  formatElapsed,
  MAX_UNFINISHED,
  stageLabel,
  targetProgress,
} from "@/lib/client/job-progress";
import { ProgressRing } from "@/components/org/dashboard/ProgressRing";
import { VideoRow } from "@/components/org/dashboard/VideoRow";

const T0 = Date.parse("2026-12-13T09:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

/** Walks the ring one second at a time through a scripted engine run. */
function run(steps: { at: number; status: JobStatus; progress: number | null; updatedAt?: number }[], seconds: number) {
  const shown: number[] = [];
  let last = 0;
  for (let s = 0; s <= seconds; s++) {
    const cur = [...steps].reverse().find((x) => x.at <= s)!;
    last = displayedProgress({
      status: cur.status,
      progress: cur.progress,
      createdAt: iso(T0),
      updatedAt: iso(T0 + (cur.updatedAt ?? cur.at) * 1000),
      now: T0 + s * 1000,
      lastShown: last,
    });
    shown.push(last);
  }
  return shown;
}

describe("progress ring value (job-progress)", () => {
  const script = [
    { at: 0, status: "queued" as const, progress: null },
    { at: 3, status: "processing" as const, progress: 0 },
    { at: 12, status: "processing" as const, progress: 10 },
    { at: 30, status: "processing" as const, progress: 40 },
    { at: 50, status: "processing" as const, progress: 62 },
    { at: 70, status: "processing" as const, progress: 90 },
    { at: 95, status: "done" as const, progress: 100 },
  ];

  it("never goes backwards, stays within 0..95 while unfinished and is exactly 100 when done", () => {
    const shown = run(script, 100);
    for (let i = 1; i < shown.length; i++) expect(shown[i]).toBeGreaterThanOrEqual(shown[i - 1]);
    shown.slice(0, 95).forEach((v) => {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(MAX_UNFINISHED);
    });
    expect(shown[95]).toBe(100);
    expect(shown[100]).toBe(100);
  });

  it("keeps moving between server updates (no stand-still second while unfinished)", () => {
    const shown = run(script, 94);
    for (let i = 1; i < shown.length; i++) expect(shown[i]).toBeGreaterThan(shown[i - 1]);
  });

  it("does not run far ahead of the server: the creep stays below the next milestone", () => {
    // Stuck at 10 for ten minutes: never claims the plan (40) is done.
    const stuck = run([{ at: 0, status: "processing", progress: 10 }], 600);
    expect(stuck[600]).toBeLessThan(10 + 12);
    expect(stuck[600]).toBeGreaterThan(10);
    // A queued job only creeps a little.
    const queued = run([{ at: 0, status: "queued", progress: null }], 600);
    expect(queued[600]).toBeLessThan(10);
  });

  it("caps at 95 even when the server says more before done", () => {
    expect(targetProgress({ status: "processing", progress: 99, createdAt: iso(T0), now: T0 + 999_000 })).toBe(MAX_UNFINISHED);
    expect(displayedProgress({ status: "processing", progress: 100, createdAt: iso(T0), now: T0, lastShown: 120 })).toBe(MAX_UNFINISHED);
    expect(displayedProgress({ status: "done", progress: 40, createdAt: iso(T0), now: T0, lastShown: 3 })).toBe(100);
  });

  it("jumps straight to the target without easing (reduced motion, first paint)", () => {
    const input = { status: "processing" as const, progress: 40, createdAt: iso(T0), updatedAt: iso(T0), now: T0 };
    expect(displayedProgress({ ...input, lastShown: 0, smooth: false })).toBe(targetProgress(input));
    expect(displayedProgress({ ...input, lastShown: 0 })).toBeLessThan(targetProgress(input));
  });

  it("names the real stage in plain words", () => {
    expect(stageLabel("queued", null)).toBe("Waiting for the editor");
    expect(stageLabel("processing", null)).toBe("Collecting the clips");
    expect(stageLabel("processing", 10)).toBe("Planning the cut");
    expect(stageLabel("processing", 40)).toBe("Rendering");
    expect(stageLabel("processing", 88)).toBe("Almost there");
    expect(stageLabel("done", 100)).toBe("Ready");
  });

  it("shows elapsed time as m:ss", () => {
    expect(formatElapsed(0)).toBe("0:00");
    expect(formatElapsed(59_999)).toBe("0:59");
    expect(formatElapsed(125_000)).toBe("2:05");
    expect(formatElapsed(-5000)).toBe("0:00");
    expect(elapsedSince(iso(T0), T0 + 83_000)).toBe("1:23");
  });
});

function job(status: JobStatus, progress: number | null): JobWithOutputs {
  const createdAt = new Date(Date.now() - 65_000).toISOString();
  return {
    id: `job-${status}`,
    festival_id: "f1",
    kind: "reel",
    status,
    progress,
    error: null,
    options: { title: "Main stage reel", aspect: "9:16" },
    media_ids: ["m1", "m2"],
    created_at: createdAt,
    updated_at: createdAt,
    outputs:
      status === "done"
        ? [{ id: "o1", job_id: `job-${status}`, url: "https://x.test/v.mp4", thumbnail_url: null, duration_s: 13, is_public: false, credited: [] }]
        : [],
  } as unknown as JobWithOutputs;
}

const row = (j: JobWithOutputs) =>
  renderToStaticMarkup(
    createElement(VideoRow, { job: j, festivalName: "Beach, Please!", accent: "#FFD400", isNew: false, onRetry: async () => {} }),
  );

describe("progress ring rendering", () => {
  it("draws an accessible ring with the elapsed time for a queued and a processing job", () => {
    const queued = row(job("queued", null));
    expect(queued).toContain('role="progressbar"');
    expect(queued).toContain("Waiting for the editor");
    expect(queued).toMatch(/1:0[56]/);

    const processing = row(job("processing", 62));
    expect(processing).toContain('aria-valuemin="0"');
    expect(processing).toContain('aria-valuemax="100"');
    expect(processing).toContain("Rendering");
    expect(processing).toContain('stroke="#FFD400"');
    expect(processing).not.toContain("Retry");
    // The ticking clock is hidden from screen readers.
    expect(processing).toMatch(/aria-hidden="true"[^>]*><span[^>]*tabular-nums/);
  });

  it("shows the finished row without a ring once done, and the failure state without a ring", () => {
    const done = row(job("done", 100));
    expect(done).not.toContain('role="progressbar"');
    expect(done).toContain("Download");

    const failed = row({ ...job("failed", 40), error: "Render crashed." });
    expect(failed).not.toContain('role="progressbar"');
    expect(failed).toContain("Retry");
  });

  it("the large ring carries the stage line and is full at 100 when done", () => {
    const big = renderToStaticMarkup(
      createElement(ProgressRing, { job: job("processing", 10), accent: "#FFFFFF", title: "Reel", size: "lg" }),
    );
    expect(big).toContain("Planning the cut");
    const full = renderToStaticMarkup(createElement(ProgressRing, { job: job("done", 100), accent: "#FFFFFF", title: "Reel" }));
    expect(full).toContain('aria-valuenow="100"');
    expect(full).toContain('stroke-dashoffset="0"');
  });
});
