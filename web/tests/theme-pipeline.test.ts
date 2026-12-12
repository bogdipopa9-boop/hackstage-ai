import { describe, expect, it, vi } from "vitest";
import { contrastRatio, fixContrast } from "@/lib/theme/contrast";
import { themeToCssVars } from "@/lib/theme/apply";
import { fontsFromCss } from "@/lib/theme/extract";
import { generateTheme, NoInputError } from "@/lib/theme/generate";
import { googleFontsHref } from "@/lib/theme/fonts";
import { DEFAULT_THEME } from "@/lib/theme/schema";

describe("contrast", () => {
  it("known pairs", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
    expect(contrastRatio("#777777", "#FFFFFF")).toBeCloseTo(4.48, 1);
  });
  it("fixContrast reaches 4.5", () => {
    const t = {
      ...DEFAULT_THEME,
      colors: { ...DEFAULT_THEME.colors, text: "#444444", onPrimary: "#FFEE00", primary: "#FFFF00" },
    };
    expect(contrastRatio(t.colors.text, t.colors.background)).toBeLessThan(4.5);
    const f = fixContrast(t);
    expect(contrastRatio(f.colors.text, f.colors.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(f.colors.onPrimary, f.colors.primary)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("apply", () => {
  it("null gives neutral values", () => {
    const v = themeToCssVars(null);
    expect(v["--c-bg"]).toBe("#000000");
    expect(v["--c-muted"]).toBe("#8A8A8A");
    expect(v["--btn-radius"]).toBe("12px");
    expect(v["--surface"]).toBe("solid");
    expect(Object.keys(v)).toHaveLength(21);
    expect(themeToCssVars(DEFAULT_THEME)).toEqual(v);
  });
});

describe("extract", () => {
  it("parses fonts from html", () => {
    const html = `<html><head>
      <style>@font-face { font-family: "Neue Fest"; src: url(/f/neue.woff2) format("woff2"); }</style>
      <link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;700" rel="stylesheet">
    </head></html>`;
    const f = fontsFromCss(html);
    expect(f.map((x) => x.family)).toEqual(["Neue Fest", "Bebas Neue", "Inter"]);
    expect(f[0].srcUrl).toBe("/f/neue.woff2");
  });
});

describe("fonts", () => {
  it("builds one href", () => {
    const href = googleFontsHref(DEFAULT_THEME);
    expect(href).toBe("https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;700&display=swap");
  });
});

describe("generate", () => {
  it("retries once after invalid tool input", async () => {
    const create = vi
      .fn()
      .mockResolvedValueOnce({
        content: [{ type: "tool_use", id: "t1", name: "set_theme", input: { version: 2 } }],
      })
      .mockResolvedValueOnce({
        content: [{ type: "tool_use", id: "t2", name: "set_theme", input: DEFAULT_THEME }],
      });
    const theme = await generateTheme({
      signals: { url: "https://x.test", ok: false, fontsFromCss: [] },
      festival: { name: "X" },
      coverUrl: "https://x.test/c.jpg",
      client: { messages: { create } } as never,
    });
    expect(theme.version).toBe(2);
    expect(create).toHaveBeenCalledTimes(2);
    const second = create.mock.calls[1][0];
    expect(second.tool_choice).toEqual({ type: "tool", name: "set_theme" });
    expect(JSON.stringify(second.messages)).toContain("validation");
  });
  it("throws NoInputError without any input", async () => {
    await expect(
      generateTheme({ signals: { url: "u", ok: false, fontsFromCss: [] }, festival: { name: "X" } }),
    ).rejects.toBeInstanceOf(NoInputError);
  });
});
