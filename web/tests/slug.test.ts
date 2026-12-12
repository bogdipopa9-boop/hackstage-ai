import { describe, expect, it } from "vitest";
import { slugify, uniqueSlug } from "@/lib/slug";

describe("slugify", () => {
  it("lowercases and collapses non a-z0-9 runs into single dashes", () => {
    expect(slugify("Electric Castle!!  2026")).toBe("electric-castle-2026");
    expect(slugify("  --Untold--  ")).toBe("untold");
  });
  it("strips diacritics", () => {
    expect(slugify("Cluj Café Fest")).toBe("cluj-cafe-fest");
  });
});

describe("uniqueSlug", () => {
  it("returns the base slug when free", async () => {
    expect(await uniqueSlug("Untold", async () => false)).toBe("untold");
  });
  it("appends -2, -3 until free", async () => {
    const taken = new Set(["untold", "untold-2"]);
    expect(await uniqueSlug("Untold", async (s) => taken.has(s))).toBe("untold-3");
  });
});
