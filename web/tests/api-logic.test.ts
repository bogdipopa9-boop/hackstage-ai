import { describe, expect, it } from "vitest";
import { isNotEnded, todayISO } from "@/lib/data/dates";
import { encodeCursor, parseCursor } from "@/lib/data/cursor";
import { isAllowedAvatarPath, isAllowedFestivalAsset, isUuid } from "@/lib/api/paths";
import { assertAcceptingSubmissions, mediaPath } from "@/lib/data/submissions";
import { registerMediaSchema } from "@/lib/validation/media";

const U = "11111111-1111-4111-8111-111111111111";
const F = "22222222-2222-4222-8222-222222222222";

describe("festival not ended", () => {
  it("counts the end date itself", () => {
    expect(isNotEnded("2026-12-12", "2026-12-12")).toBe(true);
    expect(isNotEnded("2026-12-11", "2026-12-12")).toBe(false);
    expect(isNotEnded("2027-01-01", "2026-12-12")).toBe(true);
  });
  it("todayISO is YYYY-MM-DD", () => {
    expect(todayISO(new Date("2026-12-12T23:59:59Z"))).toBe("2026-12-12");
  });
  it("rejects unpublished or ended festivals with 409", () => {
    expect(() => assertAcceptingSubmissions({ is_published: false, ends_on: "2030-01-01" })).toThrow(
      expect.objectContaining({ status: 409 }),
    );
    expect(() => assertAcceptingSubmissions({ is_published: true, ends_on: "2020-01-01" })).toThrow(
      expect.objectContaining({ status: 409 }),
    );
    expect(() => assertAcceptingSubmissions({ is_published: true, ends_on: "2030-01-01" })).not.toThrow();
  });
});

describe("cursor", () => {
  it("round-trips", () => {
    const c = { createdAt: "2026-12-12T10:00:00.123+00:00", id: F };
    expect(parseCursor(encodeCursor(c))).toEqual(c);
  });
  it("returns null for garbage", () => {
    expect(parseCursor(undefined)).toBeNull();
    expect(parseCursor("")).toBeNull();
    expect(parseCursor("not-a-cursor")).toBeNull();
    expect(parseCursor(Buffer.from("nope|" + F).toString("base64url"))).toBeNull();
    expect(parseCursor(Buffer.from("2026-12-12T10:00:00Z|x").toString("base64url"))).toBeNull();
  });
});

describe("path ownership", () => {
  it("avatar must be in own folder", () => {
    expect(isAllowedAvatarPath(`${U}/a.jpg`, U)).toBe(true);
    expect(isAllowedAvatarPath(`${F}/a.jpg`, U)).toBe(false);
    expect(isAllowedAvatarPath(`${U}/../${F}/a.jpg`, U)).toBe(false);
    expect(isAllowedAvatarPath(`${U}/`, U)).toBe(false);
  });
  it("festival assets: org-uploads/{user}/ or {festival}/", () => {
    expect(isAllowedFestivalAsset(`org-uploads/${U}/x.png`, U)).toBe(true);
    expect(isAllowedFestivalAsset(`org-uploads/${F}/x.png`, U)).toBe(false);
    expect(isAllowedFestivalAsset(`${F}/x.png`, U)).toBe(false);
    expect(isAllowedFestivalAsset(`${F}/x.png`, U, F)).toBe(true);
    expect(isAllowedFestivalAsset(`${U}/x.png`, U, F)).toBe(false);
  });
  it("isUuid", () => {
    expect(isUuid(U)).toBe(true);
    expect(isUuid("untold-2026")).toBe(false);
  });
});

describe("media registration", () => {
  const video = { type: "video", mime_type: "video/mp4", size_bytes: 1000, duration_s: 10 };
  it("accepts valid files and caps at 20", () => {
    expect(registerMediaSchema.safeParse({ files: [video] }).success).toBe(true);
    expect(registerMediaSchema.safeParse({ files: Array(21).fill(video) }).success).toBe(false);
    expect(registerMediaSchema.safeParse({ files: [] }).success).toBe(false);
  });
  it("rejects long, large, or wrong-type files", () => {
    expect(registerMediaSchema.safeParse({ files: [{ ...video, duration_s: 61 }] }).success).toBe(false);
    expect(registerMediaSchema.safeParse({ files: [{ ...video, size_bytes: 201 * 1024 * 1024 }] }).success).toBe(false);
    expect(registerMediaSchema.safeParse({ files: [{ ...video, mime_type: "image/png" }] }).success).toBe(false);
  });
  it("builds spec 03 paths", () => {
    expect(mediaPath(F, U, "m1", "video/quicktime")).toBe(`${F}/${U}/m1.mov`);
  });
});
