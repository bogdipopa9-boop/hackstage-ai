import { describe, expect, it } from "vitest";
import { brandPreviewResult, logoSlotHint, previewStatus, previewTheme, previewWebsite, type BrandPreview } from "@/lib/client/brand-preview";
import { normalizeWebsite as listingNormalize } from "@/lib/client/listing";
import { ThemeSchema } from "@/lib/theme/schema";
import { brandPreviewSchema } from "@/lib/validation/brand-preview";
import { normalizeWebsite } from "@/lib/validation/website";

const found: BrandPreview = {
  ok: true,
  host: "beach-please.ro",
  logoUrl: "https://beach-please.ro/logo.svg",
  color: "#00FF00",
  colorSource: "theme-color",
  title: "Beach, Please!",
};

describe("brand preview request", () => {
  it("normalises a bare host the way the listing form does", () => {
    expect(brandPreviewSchema.parse({ url: "beach-please.ro" })).toEqual({ url: "https://beach-please.ro/" });
    expect(brandPreviewSchema.parse({ url: "  https://beach-please.ro/line-up " }).url).toBe("https://beach-please.ro/line-up");
    expect(listingNormalize).toBe(normalizeWebsite);
  });

  it("rejects empty, host-less and oversized urls", () => {
    expect(brandPreviewSchema.safeParse({ url: "" }).success).toBe(false);
    expect(brandPreviewSchema.safeParse({ url: "localhost" }).success).toBe(false);
    expect(brandPreviewSchema.safeParse({}).success).toBe(false);
    expect(brandPreviewSchema.safeParse({ url: `https://x.ro/${"a".repeat(2048)}` }).success).toBe(false);
  });
});

describe("previewWebsite", () => {
  it("only previews hosts with a real-looking top-level domain", () => {
    expect(previewWebsite("beach-please.ro")).toBe("https://beach-please.ro/");
    expect(previewWebsite("beach-please.r")).toBeNull();
    expect(previewWebsite("beach")).toBeNull();
    expect(previewWebsite("")).toBeNull();
    expect(previewWebsite("http://untold.com/ro")).toBe("http://untold.com/ro");
  });
});

describe("brandPreviewResult", () => {
  it("shapes extractSite's signals", () => {
    expect(
      brandPreviewResult({
        url: "https://www.beach-please.ro/",
        ok: true,
        via: "fetch",
        title: "Beach, Please!",
        logoUrl: "https://beach-please.ro/logo.svg",
        logoFrom: "img",
        color: { hex: "#00FF00", from: "theme-color" },
        description: "ignored",
      }),
    ).toEqual({ ...found });
  });

  it("returns nulls for an unreadable site", () => {
    expect(brandPreviewResult({ url: "https://nope.ro/", ok: false })).toEqual({
      ok: false,
      host: "nope.ro",
      logoUrl: null,
      color: null,
      colorSource: null,
      title: null,
    });
  });
});

describe("previewTheme", () => {
  it("is a valid version 3 theme with the found colour and logo", () => {
    const t = previewTheme(found);
    expect(t).toEqual({ version: 3, colors: { primary: "#00FF00" }, logoUrl: found.logoUrl, colorSource: "theme-color" });
    expect(ThemeSchema.safeParse(t).success).toBe(true);
  });

  it("falls back to CrowdCut's accent when only a logo was found", () => {
    const t = previewTheme({ ...found, color: null, colorSource: null });
    expect(t?.colors.primary).toBe("#FFFFFF");
    expect(t?.colorSource).toBe("default");
    expect(t?.logoUrl).toBe(found.logoUrl);
  });

  it("is null when nothing was found", () => {
    expect(previewTheme(null)).toBeNull();
    expect(previewTheme({ ...found, ok: false, logoUrl: null, color: null, colorSource: null })).toBeNull();
  });
});

describe("previewStatus", () => {
  it("covers every state", () => {
    expect(previewStatus({ kind: "idle" })).toMatch(/Add your website/);
    expect(previewStatus({ kind: "loading", host: "beach-please.ro" })).toBe("Reading beach-please.ro…");
    expect(previewStatus({ kind: "done", preview: found })).toBe("Found your logo and colour");
    const fail = "Couldn't read beach-please.ro. You can pick a colour and upload a logo after creating.";
    expect(previewStatus({ kind: "error", host: "beach-please.ro" })).toBe(fail);
    expect(previewStatus({ kind: "done", preview: { ...found, ok: false, logoUrl: null, color: null } })).toBe(fail);
    expect(previewStatus({ kind: "done", preview: { ...found, logoUrl: null } })).toMatch(/^Found your colour/);
    expect(previewStatus({ kind: "done", preview: { ...found, color: null } })).toMatch(/^Found your logo\./);
    expect(previewStatus({ kind: "done", preview: { ...found, logoUrl: null, color: null } })).toMatch(/^No logo or colour/);
  });
});

describe("logoSlotHint", () => {
  it("shows the found logo with its source, a hint while reading, else nothing", () => {
    expect(logoSlotHint({ kind: "done", preview: found })).toEqual({
      kind: "found",
      url: "https://beach-please.ro/logo.svg",
      caption: "From beach-please.ro",
      useLabel: "Use the one from beach-please.ro",
    });
    expect(logoSlotHint({ kind: "loading", host: "tiff.ro" })).toEqual({ kind: "loading", text: "Looking on tiff.ro…" });
    expect(logoSlotHint({ kind: "done", preview: { ...found, logoUrl: null } })).toBeNull();
    expect(logoSlotHint({ kind: "error", host: "tiff.ro" })).toBeNull();
    expect(logoSlotHint({ kind: "idle" })).toBeNull();
  });
});
