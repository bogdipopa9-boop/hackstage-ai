import { describe, expect, it } from "vitest";
import { updateMeSchema } from "@/lib/validation/me";
import { registerMediaSchema } from "@/lib/validation/media";
import { consentText } from "@/lib/limits";

const file = { type: "video" as const, mime_type: "video/mp4", size_bytes: 1000, duration_s: 10 };

describe("updateMeSchema", () => {
  it("rejects display_name of 0 and 41 chars, accepts 1 and 40", () => {
    expect(updateMeSchema.safeParse({ display_name: "" }).success).toBe(false);
    expect(updateMeSchema.safeParse({ display_name: "a".repeat(41) }).success).toBe(false);
    expect(updateMeSchema.safeParse({ display_name: "a" }).success).toBe(true);
    expect(updateMeSchema.safeParse({ display_name: "a".repeat(40) }).success).toBe(true);
  });
});

describe("registerMediaSchema", () => {
  it("rejects more than 20 files, accepts 20", () => {
    expect(registerMediaSchema.safeParse({ files: Array(21).fill(file) }).success).toBe(false);
    expect(registerMediaSchema.safeParse({ files: Array(20).fill(file) }).success).toBe(true);
  });
  it("rejects over-limit video length, size and type", () => {
    expect(registerMediaSchema.safeParse({ files: [{ ...file, duration_s: 61 }] }).success).toBe(false);
    expect(registerMediaSchema.safeParse({ files: [{ ...file, size_bytes: 201 * 1024 * 1024 }] }).success).toBe(false);
    expect(registerMediaSchema.safeParse({ files: [{ ...file, mime_type: "video/avi" }] }).success).toBe(false);
  });
  it("accepts a valid trim, null or missing trim values", () => {
    const ok = (f: object) => registerMediaSchema.safeParse({ files: [f] }).success;
    expect(ok({ ...file, trim_start_s: 1.25, trim_end_s: 7.5 })).toBe(true);
    expect(ok({ ...file, trim_start_s: 0, trim_end_s: 10 })).toBe(true);
    expect(ok({ ...file, trim_start_s: null, trim_end_s: null })).toBe(true);
    expect(ok(file)).toBe(true);
  });
  it("rejects trims outside 0 ≤ start < end ≤ duration_s, half trims and trimmed photos", () => {
    const ok = (f: object) => registerMediaSchema.safeParse({ files: [f] }).success;
    expect(ok({ ...file, trim_start_s: 5, trim_end_s: 5 })).toBe(false);
    expect(ok({ ...file, trim_start_s: 6, trim_end_s: 5 })).toBe(false);
    expect(ok({ ...file, trim_start_s: -1, trim_end_s: 5 })).toBe(false);
    expect(ok({ ...file, trim_start_s: 1, trim_end_s: 10.01 })).toBe(false);
    expect(ok({ ...file, trim_start_s: 1 })).toBe(false);
    expect(ok({ ...file, trim_start_s: null, trim_end_s: 4 })).toBe(false);
    expect(ok({ type: "video", mime_type: "video/mp4", size_bytes: 1000, trim_start_s: 1, trim_end_s: 2 })).toBe(false);
    expect(ok({ type: "image", mime_type: "image/jpeg", size_bytes: 1000, trim_start_s: 0, trim_end_s: 1 })).toBe(false);
  });
});

describe("consentText", () => {
  it("includes the festival name", () => {
    expect(consentText("Untold")).toContain("let Untold and this app");
  });
});
