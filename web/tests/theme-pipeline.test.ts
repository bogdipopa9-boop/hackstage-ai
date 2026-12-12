import { describe, expect, it, vi } from "vitest";
import { accentOnDark, contrastRatio, readableOn } from "@/lib/theme/contrast";
import { festivalAccent, festivalLogo, festivalVars, parseTheme } from "@/lib/theme/v2";
import { generateAccent, isSvgUrl } from "@/lib/theme/generate";
import { DEFAULT_THEME } from "@/lib/theme/schema";
import type { SiteSignals } from "@/lib/theme/extract";

const theme = (primary: string, logoUrl?: string) => ({ version: 3, colors: { primary }, ...(logoUrl ? { logoUrl } : {}) });

describe("contrast", () => {
  it("known pairs", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
    expect(contrastRatio("#777777", "#FFFFFF")).toBeCloseTo(4.48, 1);
  });

  it("accentOnDark keeps a bright accent and lightens a dark one to 4.5:1 on black", () => {
    expect(accentOnDark("#00FF00")).toBe("#00FF00");
    expect(accentOnDark("#F1FF55")).toBe("#F1FF55");
    for (const dark of ["#005296", "#9E0000", "#1A0C3D", "#000080"]) {
      const out = accentOnDark(dark);
      expect(out, dark).not.toBe(dark);
      expect(contrastRatio(out, "#000000"), dark).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("readableOn picks black on light accents and white on dark ones", () => {
    expect(readableOn("#00FF00")).toBe("#000000");
    expect(readableOn("#F1FF00")).toBe("#000000");
    expect(readableOn("#FFFFFF")).toBe("#000000");
    expect(readableOn("#000080")).toBe("#FFFFFF");
    expect(readableOn("#9E0000")).toBe("#FFFFFF");
  });
});

describe("festival accent and logo (lib/theme/v2)", () => {
  it("only sets the accent variables", () => {
    expect(festivalVars(theme("#00FF00"))).toEqual({ "--c-primary": "#00FF00", "--c-on-primary": "#000000", "--c-accent": "#00FF00" });
    expect(festivalVars(null)).toEqual({ "--c-primary": "#FFFFFF", "--c-on-primary": "#000000", "--c-accent": "#FFFFFF" });
    expect(festivalVars(DEFAULT_THEME)).toEqual(festivalVars(null));
  });

  it("lightens a dark brand colour for the black page and puts a readable colour on it", () => {
    const { accent, onAccent } = festivalAccent(theme("#1A0C3D"));
    expect(accent).not.toBe("#1A0C3D");
    expect(contrastRatio(accent, "#000000")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(onAccent, accent)).toBeGreaterThanOrEqual(4.5);
    expect(["#000000", "#FFFFFF"]).toContain(onAccent);
  });

  it("parses v3 and old v2 rows, null for garbage", () => {
    expect(parseTheme({ nope: true })).toBeNull();
    expect(parseTheme(null)).toBeNull();
    expect(parseTheme(DEFAULT_THEME)).toEqual(DEFAULT_THEME);
    expect(parseTheme({ version: 2, colors: { primary: "#F1FF00", background: "#000000" }, fonts: {} })?.colors).toEqual({ primary: "#F1FF00" });
  });

  it("the uploaded logo wins over the scraped one", () => {
    const t = theme("#00FF00", "https://site/logo.png");
    expect(festivalLogo(t, "https://x.supabase.co/covers/up.png")).toBe("https://x.supabase.co/covers/up.png");
    expect(festivalLogo(t, null)).toBe("https://site/logo.png");
    expect(festivalLogo(t)).toBe("https://site/logo.png");
    expect(festivalLogo(theme("#00FF00"), "")).toBeNull();
    expect(festivalLogo(null)).toBeNull();
  });
});

describe("generateAccent (LLM colour fallback)", () => {
  const signals: SiteSignals = { url: "https://fest.test", ok: true, title: "Fest" };
  const answer = (input: unknown) => vi.fn().mockResolvedValue({ content: [{ type: "tool_use", id: "t", name: "set_brand_color", input }] });
  const client = (create: ReturnType<typeof vi.fn>) => ({ messages: { create } }) as never;

  it("returns the tool's hex, asking for exactly one tool call", async () => {
    const create = answer({ color: "#ff00aa" });
    const hex = await generateAccent({ signals, festival: { name: "Fest" }, logoUrl: "https://fest.test/logo.png", client: client(create) });
    expect(hex).toBe("#FF00AA");
    const req = create.mock.calls[0][0];
    expect(req.tool_choice).toEqual({ type: "tool", name: "set_brand_color" });
    expect(JSON.stringify(req.messages)).toContain("https://fest.test/logo.png");
  });

  it("returns null for a garbage answer or no tool call", async () => {
    expect(await generateAccent({ signals, festival: { name: "F" }, coverUrl: "https://c/x.jpg", client: client(answer({ color: "brand green" })) })).toBeNull();
    expect(await generateAccent({ signals, festival: { name: "F" }, coverUrl: "https://c/x.jpg", client: client(answer({})) })).toBeNull();
    const text = vi.fn().mockResolvedValue({ content: [{ type: "text", text: "#00FF00" }] });
    expect(await generateAccent({ signals, festival: { name: "F" }, coverUrl: "https://c/x.jpg", client: client(text) })).toBeNull();
  });

  it("returns null when the call throws (bad image, timeout)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const create = vi.fn().mockRejectedValue(new Error("Could not process image"));
    expect(await generateAccent({ signals, festival: { name: "F" }, coverUrl: "https://c/x.jpg", client: client(create) })).toBeNull();
  });

  it("returns null without calling the model when there is no image", async () => {
    const create = answer({ color: "#00FF00" });
    expect(await generateAccent({ signals, festival: { name: "F" }, client: client(create) })).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it("skips an SVG logo and falls back to the cover", async () => {
    const create = answer({ color: "#00FF00" });
    await generateAccent({
      signals,
      festival: { name: "F" },
      logoUrl: "https://beachpleaseapp.b-cdn.net/site/bplogo.svg",
      coverUrl: "https://fest.test/cover.webp",
      client: client(create),
    });
    const sent = JSON.stringify(create.mock.calls[0][0].messages);
    expect(sent).not.toContain("bplogo.svg");
    expect(sent).toContain("https://fest.test/cover.webp");
  });

  it("with only an SVG logo and no screenshot or cover, does not call the model", async () => {
    const create = answer({ color: "#00FF00" });
    expect(await generateAccent({ signals, festival: { name: "F" }, logoUrl: "https://x.test/logo.svg?v=2", client: client(create) })).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it("keeps the screenshot next to the logo or cover", async () => {
    const create = answer({ color: "#00FF00" });
    await generateAccent({
      signals: { ...signals, screenshotUrl: "https://shots.test/s.png" },
      festival: { name: "F" },
      logoUrl: "https://x.test/logo.svg",
      client: client(create),
    });
    const content = create.mock.calls[0][0].messages[0].content as { type: string; source?: { url: string } }[];
    expect(content.filter((b) => b.type === "image").map((b) => b.source?.url)).toEqual(["https://shots.test/s.png"]);
  });

  it("recognises SVG URLs, also behind an image proxy", () => {
    expect(isSvgUrl("https://x.test/logo.svg")).toBe(true);
    expect(isSvgUrl("https://x.test/logo.SVG?v=3")).toBe(true);
    expect(isSvgUrl("https://x.test/_next/image?url=%2Flogo.svg&w=96&q=75")).toBe(true);
    expect(isSvgUrl("data:image/svg+xml;base64,AAA")).toBe(true);
    expect(isSvgUrl("https://x.test/logo.png")).toBe(false);
    expect(isSvgUrl("https://x.test/svg-logos/logo.webp")).toBe(false);
  });
});
