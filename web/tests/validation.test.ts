import { describe, expect, it } from "vitest";
import { avatarUploadSchema, updateMeSchema } from "@/lib/validation/me";
import { registerMediaSchema } from "@/lib/validation/media";
import {
  coverUploadSchema,
  createFestivalSchema,
  isCalendarDate,
  updateFestivalSchema,
} from "@/lib/validation/festivals";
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
  it("artist_id (added 12 Dec): a line-up slug, null or missing", () => {
    const ok = (f: object) => registerMediaSchema.safeParse({ files: [f] }).success;
    expect(ok({ ...file, artist_id: "dj-snake" })).toBe(true);
    expect(ok({ ...file, artist_id: "dj-snake-2" })).toBe(true);
    expect(ok({ ...file, artist_id: null })).toBe(true);
    expect(ok(file)).toBe(true);
    expect(ok({ ...file, artist_id: "DJ Snake" })).toBe(false);
    expect(ok({ ...file, artist_id: "" })).toBe(false);
    expect(ok({ ...file, artist_id: "a".repeat(89) })).toBe(false);
  });
});

describe("updateFestivalSchema artists (added 12 Dec)", () => {
  const ok = (artists: unknown) => updateFestivalSchema.safeParse({ artists }).success;
  it("accepts names with optional https photos, up to 200", () => {
    expect(ok([])).toBe(true);
    expect(ok([{ name: "DJ Snake" }, { name: "IDK", image_url: null }, { name: "RAVA", image_url: "https://x.test/r.png" }])).toBe(true);
    expect(ok(Array.from({ length: 200 }, (_, i) => ({ name: `Act ${i}` })))).toBe(true);
  });
  it("rejects more than 200, empty or long names, non-https photos and plain strings", () => {
    expect(ok(Array.from({ length: 201 }, (_, i) => ({ name: `Act ${i}` })))).toBe(false);
    expect(ok([{ name: " " }])).toBe(false);
    expect(ok([{ name: "x".repeat(81) }])).toBe(false);
    expect(ok([{ name: "A", image_url: "http://x.test/a.png" }])).toBe(false);
    expect(ok(["DJ Snake"])).toBe(false);
  });
});

describe("consentText", () => {
  it("includes the festival name", () => {
    expect(consentText("Untold")).toContain("let Untold and this app");
  });
});

describe("festival dates", () => {
  const listing = {
    name: "Untold",
    website_url: "https://untold.com",
    city: "Cluj-Napoca",
    starts_on: "2027-08-05",
    ends_on: "2027-08-08",
  };
  it("isCalendarDate accepts real dates (incl. leap day) and rejects impossible ones", () => {
    expect(isCalendarDate("2027-08-05")).toBe(true);
    expect(isCalendarDate("2028-02-29")).toBe(true);
    expect(isCalendarDate("2027-02-29")).toBe(false);
    expect(isCalendarDate("2026-02-30")).toBe(false);
    expect(isCalendarDate("2026-13-01")).toBe(false);
    expect(isCalendarDate("2026-00-10")).toBe(false);
  });
  it("create and update reject impossible dates (400, not a database 500)", () => {
    expect(createFestivalSchema.safeParse(listing).success).toBe(true);
    expect(createFestivalSchema.safeParse({ ...listing, starts_on: "2026-02-30" }).success).toBe(false);
    expect(createFestivalSchema.safeParse({ ...listing, ends_on: "2026-13-01" }).success).toBe(false);
    expect(updateFestivalSchema.safeParse({ ends_on: "2026-04-31" }).success).toBe(false);
    expect(updateFestivalSchema.safeParse({ ends_on: "2026-04-30" }).success).toBe(true);
  });
  it("update accepts null lat/lng to clear the location; create does not", () => {
    expect(updateFestivalSchema.safeParse({ lat: null, lng: null }).success).toBe(true);
    expect(updateFestivalSchema.safeParse({ lat: 46.77, lng: 23.62 }).success).toBe(true);
    expect(updateFestivalSchema.safeParse({ lat: 91 }).success).toBe(false);
    expect(createFestivalSchema.safeParse({ ...listing, lat: null }).success).toBe(false);
  });
});

describe("upload mime types", () => {
  it("cover upload accepts photos and SVG logos, nothing else", () => {
    const ok = (mime_type: string) => coverUploadSchema.safeParse({ kind: "logo", mime_type }).success;
    expect(ok("image/jpeg")).toBe(true);
    expect(ok("image/png")).toBe(true);
    expect(ok("image/webp")).toBe(true);
    expect(ok("image/svg+xml")).toBe(true);
    expect(ok("text/html")).toBe(false);
    expect(ok("video/mp4")).toBe(false);
    expect(ok("")).toBe(false);
  });
  it("avatar upload accepts photo types or no mime at all, never SVG/HTML", () => {
    const ok = (body: object) => avatarUploadSchema.safeParse(body).success;
    expect(ok({})).toBe(true);
    expect(ok({ mime_type: "image/heic" })).toBe(true);
    expect(ok({ mime_type: "image/jpeg" })).toBe(true);
    expect(ok({ mime_type: "image/svg+xml" })).toBe(false);
    expect(ok({ mime_type: "text/html" })).toBe(false);
  });
});
