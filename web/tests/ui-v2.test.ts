import { describe, expect, it } from "vitest";
import { fractionAt, HANDLE_W, keyDelta, lengthText, tenthsText } from "@/lib/client/trim-strip";
import { LOGO_BOX, logoSize, WORDMARK_WIDTH } from "@/lib/client/logo-size";
import { CAMERA_CONSTRAINTS, isMirrored, otherFacing } from "@/lib/client/camera";
import { DEMO_FESTIVALS, demoFestival, demoFestivalList } from "@/lib/demo/festivals";
import { ThemeSchema } from "@/lib/theme/schema";
import { festivalVars, parseTheme } from "@/lib/theme/v2";
import { isNotEnded } from "@/lib/data/dates";

describe("trim strip geometry (V2Review)", () => {
  it("maps a pointer to a fraction of the filmstrip between the two handles", () => {
    // 294 px strip at x=76: filmstrip from 90 to 356 (266 px).
    expect(fractionAt(76 + HANDLE_W, 76, 294)).toBe(0);
    expect(fractionAt(76 + 294 - HANDLE_W, 76, 294)).toBe(1);
    expect(fractionAt(76 + HANDLE_W + 133, 76, 294)).toBeCloseTo(0.5);
    expect(fractionAt(0, 76, 294)).toBeLessThan(0);
    expect(fractionAt(100, 0, 20)).toBe(0); // no room for a filmstrip
  });

  it("shows the kept length as m:ss with at least one second", () => {
    expect(lengthText(6.9)).toBe("0:07");
    expect(lengthText(0.3)).toBe("0:01");
    expect(lengthText(59.6)).toBe("1:00");
    expect(lengthText(75)).toBe("1:15");
  });

  it("shows handle times with tenths, rounded down", () => {
    expect(tenthsText(0)).toBe("0:00.0");
    expect(tenthsText(3.46)).toBe("0:03.4");
    expect(tenthsText(12.99)).toBe("0:12.9");
    expect(tenthsText(61.25)).toBe("1:01.2");
  });

  it("steps handles by 0.1 s, 1 s with Shift, and jumps with Home / End", () => {
    expect(keyDelta("ArrowLeft", false, 10)).toBe(-0.1);
    expect(keyDelta("ArrowUp", false, 10)).toBe(0.1);
    expect(keyDelta("ArrowRight", true, 10)).toBe(1);
    expect(keyDelta("Home", false, 10)).toBe(-10);
    expect(keyDelta("End", false, 10)).toBe(10);
    expect(keyDelta("a", false, 10)).toBeNull();
  });
});

describe("capture logo size (V2Capture)", () => {
  it("draws tall marks inside the 248 x 191 box", () => {
    expect(logoSize(1)).toEqual(LOGO_BOX);
    expect(logoSize(2)).toEqual(LOGO_BOX);
    expect(logoSize(0)).toEqual(LOGO_BOX); // SVG without intrinsic size
  });

  it("gives wide wordmarks about 214 px", () => {
    expect(logoSize(200 / 32)).toEqual({ width: WORDMARK_WIDTH, height: 34.2 });
    expect(logoSize(226 / 26).width).toBe(WORDMARK_WIDTH);
  });
});

describe("camera flip", () => {
  it("switches between back and front, mirroring only the front camera", () => {
    expect(otherFacing("environment")).toBe("user");
    expect(otherFacing("user")).toBe("environment");
    expect(isMirrored("user")).toBe(true);
    expect(isMirrored("environment")).toBe(false);
  });

  it("asks for at most 1080p on the chosen camera", () => {
    const c = CAMERA_CONSTRAINTS("user");
    expect(c.video).toMatchObject({ facingMode: "user", width: { ideal: 1920 }, height: { ideal: 1080 } });
  });
});

describe("demo festivals", () => {
  it("have valid themes with the UI v2 accents and logos", () => {
    for (const f of DEMO_FESTIVALS) {
      expect(ThemeSchema.safeParse(f.theme).success, f.slug).toBe(true);
      expect(parseTheme(f.theme)?.logoUrl).toMatch(/^https:\/\//);
    }
    const accent = (slug: string) => parseTheme(demoFestival(slug)!.theme)!.colors.primary;
    expect(accent("beach-please")).toBe("#00FF00");
    expect(accent("untold")).toBe("#F1FF55");
    expect(accent("electric-castle")).toBe("#F1FF00");
  });

  it("draw their accents as chosen (all bright enough for the black page) with black text on them", () => {
    const vars = (slug: string) => festivalVars(parseTheme(demoFestival(slug)!.theme));
    expect(vars("beach-please")).toEqual({ "--c-primary": "#00FF00", "--c-on-primary": "#000000", "--c-accent": "#00FF00" });
    expect(vars("untold")["--c-primary"]).toBe("#F1FF55");
    expect(vars("electric-castle")["--c-primary"]).toBe("#F1FF00");
    expect(vars("electric-castle")["--c-on-primary"]).toBe("#000000");
    for (const f of DEMO_FESTIVALS) expect(Object.keys(festivalVars(parseTheme(f.theme))), f.slug).toHaveLength(3);
  });

  it("are open for clips, unique and listed by start date", () => {
    expect(DEMO_FESTIVALS.every((f) => isNotEnded(f.ends_on))).toBe(true);
    expect(new Set(DEMO_FESTIVALS.map((f) => f.slug)).size).toBe(DEMO_FESTIVALS.length);
    const list = demoFestivalList();
    expect(list.map((f) => f.starts_on)).toEqual([...list.map((f) => f.starts_on)].sort());
    expect(demoFestival("demo-untold")?.slug).toBe("untold");
    expect(demoFestival("nope")).toBeNull();
  });
});

describe("review fixes: recordings and uploads", () => {
  it("clamps a full-length in-app recording to 60 s but leaves picked files alone", async () => {
    const { recordedDuration } = await import("@/lib/client/media-store");
    expect(recordedDuration(60.04, true)).toBe(60);
    expect(recordedDuration(42.5, true)).toBe(42.5);
    expect(recordedDuration(61, true)).toBe(61); // really too long
    expect(recordedDuration(60.04, false)).toBe(60.04);
    expect(recordedDuration(undefined, true)).toBeUndefined();
  });

  it("times out stalled uploads after 60 s, longer for big files", async () => {
    const { uploadTimeoutMs } = await import("@/lib/client/upload");
    expect(uploadTimeoutMs(1_000_000)).toBe(60_000);
    expect(uploadTimeoutMs(50_000_000)).toBe(1_000_000);
  });

  it("treats final 4xx answers as not retryable", async () => {
    const { isFatalUploadError } = await import("@/lib/client/upload");
    const { ApiClientError } = await import("@/lib/client/api");
    expect(isFatalUploadError(new ApiClientError(409, "festival_closed", "Uploads are closed"))).toBe(true);
    expect(isFatalUploadError(new ApiClientError(400, "validation", "bad"))).toBe(true);
    expect(isFatalUploadError(new ApiClientError(401, "unauthorized", "x"))).toBe(false);
    expect(isFatalUploadError(new ApiClientError(429, "rate", "x"))).toBe(false);
    expect(isFatalUploadError(new ApiClientError(500, "internal", "x"))).toBe(false);
    expect(isFatalUploadError(new TypeError("Failed to fetch"))).toBe(false);
  });
});
