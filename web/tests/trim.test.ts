import { describe, expect, it } from "vitest";
import { clampTrim, isTrimmed, isValidTrim, MIN_TRIM_FRACTION, roundTrim, trimFields } from "@/lib/trim";

describe("trim helpers", () => {
  it("rounds seconds to 0.01", () => {
    expect(roundTrim(1.23456)).toBe(1.23);
    expect(roundTrim(6.899999)).toBe(6.9);
  });

  it("validates 0 ≤ start < end ≤ duration", () => {
    expect(isValidTrim(0, 10, 10)).toBe(true);
    expect(isValidTrim(2.5, 3, 10)).toBe(true);
    expect(isValidTrim(3, 3, 10)).toBe(false);
    expect(isValidTrim(-0.01, 3, 10)).toBe(false);
    expect(isValidTrim(1, 10.01, 10)).toBe(false);
    expect(isValidTrim(1, NaN, 10)).toBe(false);
  });

  it("clamps into the clip and keeps at least a tenth of it", () => {
    expect(MIN_TRIM_FRACTION).toBe(0.1);
    expect(clampTrim({ start: -2, end: 20 }, 10)).toEqual({ start: 0, end: 10 });
    expect(clampTrim({ start: 5, end: 5.2 }, 10)).toEqual({ start: 5, end: 6 });
    expect(clampTrim({ start: 5.5, end: 6 }, 10, "start")).toEqual({ start: 5, end: 6 });
    expect(clampTrim({ start: 9.5, end: 10 }, 10, "start")).toEqual({ start: 9, end: 10 });
    expect(clampTrim({ start: 0, end: 0.3 }, 10)).toEqual({ start: 0, end: 1 });
  });

  it("sends rounded values only for a real trim", () => {
    expect(isTrimmed(undefined, 10)).toBe(false);
    expect(isTrimmed({ start: 0, end: 10 }, 10)).toBe(false);
    expect(isTrimmed({ start: 0.001, end: 9.999 }, 10)).toBe(false);
    expect(trimFields({ start: 0, end: 10 }, 10)).toEqual({ trim_start_s: null, trim_end_s: null });
    expect(trimFields({ start: 1.234, end: 6.789 }, 10)).toEqual({ trim_start_s: 1.23, trim_end_s: 6.79 });
    expect(trimFields({ start: 1, end: 6 }, undefined)).toEqual({ trim_start_s: null, trim_end_s: null });
    // end at the clip's end stays within the rounded duration
    expect(trimFields({ start: 2, end: 6.896 }, 6.896)).toEqual({ trim_start_s: 2, trim_end_s: 6.9 });
  });
});
