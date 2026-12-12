import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, ThemeSchema } from "@/lib/theme/schema";

describe("ThemeSchema", () => {
  it("accepts DEFAULT_THEME", () => {
    expect(ThemeSchema.safeParse(DEFAULT_THEME).success).toBe(true);
  });
  it("rejects a bad hex color", () => {
    const t = { ...DEFAULT_THEME, colors: { ...DEFAULT_THEME.colors, primary: "red" } };
    expect(ThemeSchema.safeParse(t).success).toBe(false);
  });
  it("rejects a ctaLabel over 24 chars", () => {
    const t = { ...DEFAULT_THEME, copy: { ...DEFAULT_THEME.copy, ctaLabel: "x".repeat(25) } };
    expect(ThemeSchema.safeParse(t).success).toBe(false);
  });
  it("rejects a tagline over 60 chars", () => {
    const t = { ...DEFAULT_THEME, copy: { ...DEFAULT_THEME.copy, tagline: "x".repeat(61) } };
    expect(ThemeSchema.safeParse(t).success).toBe(false);
  });
});
