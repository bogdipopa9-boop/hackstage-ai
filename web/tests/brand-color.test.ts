import { describe, expect, it } from "vitest";
import {
  brandingColor,
  cssVarColor,
  inlineCss,
  isBrandColor,
  mostUsedCssColor,
  parseCssColor,
  pickBrandColor,
  themeColorFromHtml,
} from "@/lib/theme/brand-color";

describe("parseCssColor", () => {
  it("reads hex in all lengths", () => {
    expect(parseCssColor("#0f0")).toBe("#00FF00");
    expect(parseCssColor("#0f08")).toBe("#00FF00");
    expect(parseCssColor("#F1FF55")).toBe("#F1FF55");
    expect(parseCssColor("#f1ff5580")).toBe("#F1FF55");
    expect(parseCssColor("#12345")).toBeNull();
  });

  it("reads rgb() and hsl() in comma and space syntax", () => {
    expect(parseCssColor("rgb(241, 255, 0)")).toBe("#F1FF00");
    expect(parseCssColor("rgba(0,255,0,.5)")).toBe("#00FF00");
    expect(parseCssColor("rgb(0 255 0 / 50%)")).toBe("#00FF00");
    expect(parseCssColor("rgb(100%, 0%, 0%)")).toBe("#FF0000");
    expect(parseCssColor("hsl(120, 100%, 50%)")).toBe("#00FF00");
    expect(parseCssColor("hsla(0 100% 50% / .3)")).toBe("#FF0000");
    expect(parseCssColor("rgb(1, 2)")).toBeNull();
  });

  it("reads a few names, ignores !important and case, rejects the rest", () => {
    expect(parseCssColor("Lime")).toBe("#00FF00");
    expect(parseCssColor("#00ff00 !important")).toBe("#00FF00");
    expect(parseCssColor("  red  ")).toBe("#FF0000");
    expect(parseCssColor("var(--x)")).toBeNull();
    expect(parseCssColor("transparent")).toBeNull();
    expect(parseCssColor("")).toBeNull();
  });
});

describe("isBrandColor", () => {
  it("accepts saturated mid colours", () => {
    for (const c of ["#00FF00", "#F1FF55", "#F1FF00", "#FDB735", "#9E0000", "#005296"]) expect(isBrandColor(c), c).toBe(true);
  });
  it("rejects near black, near white and greys", () => {
    for (const c of ["#000000", "#05070A", "#FFFFFF", "#F8F8F8", "#808080", "#54595F", "#F3F3F0"]) expect(isBrandColor(c), c).toBe(false);
  });
  it("rejects framework defaults (Bootstrap, WordPress, Swiper, Elementor)", () => {
    for (const c of ["#0D6EFD", "#007BFF", "#2271B1", "#007AFF", "#007aff", "#6EC1E4", "#61CE70"]) expect(isBrandColor(c), c).toBe(false);
  });
});

describe("themeColorFromHtml", () => {
  it("prefers light / unscoped tags over dark ones and skips non-brand colours", () => {
    const html = `<head>
      <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#FF00AA">
      <meta name="theme-color" content="#ffffff">
      <meta name="Theme-Color" media="(prefers-color-scheme: light)" content="#00ff00">
    </head>`;
    expect(themeColorFromHtml(html)).toBe("#00FF00");
  });
  it("falls back to the dark tag and is null for black / missing", () => {
    expect(themeColorFromHtml(`<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#F1FF00">`)).toBe("#F1FF00");
    expect(themeColorFromHtml(`<meta name="theme-color" content="#05070A">`)).toBeNull();
    expect(themeColorFromHtml("<title>x</title>")).toBeNull();
  });
});

describe("cssVarColor", () => {
  it("ranks brand over primary over accent over main", () => {
    const css = `:root{--main-color:#ff0000;--accent:#00ffff;--primary:#0000ff;--brand-color:#00ff00}`;
    expect(cssVarColor(css)).toBe("#00FF00");
    expect(cssVarColor(`:root{--main-color:#ff0000;--accent:#00ffff}`)).toBe("#00FFFF");
    expect(cssVarColor(`:root{--theme-red:#ff0000}`)).toBe("#FF0000");
  });

  it("skips text, background, border and Bootstrap tokens", () => {
    const css = `:root{--primary-text:#ff0000;--bg-primary:#ff00ff;--primary-border:#00ffff;--bs-primary:#ff8800;--accent:#00ff00}`;
    expect(cssVarColor(css)).toBe("#00FF00");
  });

  it("resolves one level of var() and ignores unresolvable ones", () => {
    expect(cssVarColor(`:root{--green:#00ff00;--brand:var(--green)}`)).toBe("#00FF00");
    expect(cssVarColor(`:root{--brand:var(--missing, #ff0000)}`)).toBeNull();
    expect(cssVarColor(`:root{--a:#00ff00;--b:var(--a);--brand:var(--b)}`)).toBeNull();
  });

  it("keeps the first definition and skips non-brand values", () => {
    expect(cssVarColor(`:root{--brand:#ffffff;--primary:#f1ff00} .dark{--primary:#ff0000}`)).toBe("#F1FF00");
  });

  // Live check 12 Dec 2026: untold.com and neversea.com came out #007AFF from Swiper's --swiper-theme-color.
  it("ignores third-party widget variables (Swiper's theme colour)", () => {
    expect(cssVarColor(`:root{--swiper-theme-color:#007aff;--swiper-navigation-color:#ff0000}`)).toBeNull();
    expect(cssVarColor(`:root{--swiper-theme-color:#ff0000;--accent:#ccff00}`)).toBe("#CCFF00");
  });

  // Live check 12 Dec 2026: jazzinthepark.ro came out #6EC1E4, Elementor's untouched default primary,
  // and its own --jip-primary-light-hover tint before --jip-primary-normal.
  it("skips Elementor's default globals and puts plain tokens before shade / state variants", () => {
    const css = `:root{--e-global-color-primary:#6EC1E4;--e-global-color-accent:#61CE70}
      .x{--jip-primary-light:#e6eef5;--jip-primary-light-hover:#d9e5ef;--jip-primary-normal:#005296;--jip-primary-dark:#003e71}`;
    expect(cssVarColor(css)).toBe("#005296");
    expect(cssVarColor(`:root{--primary-200:#ff99cc;--primary-hover:#ff0000;--primary:#00aa00}`)).toBe("#00AA00");
    // A customised Elementor global still counts.
    expect(cssVarColor(`:root{--e-global-color-primary:#F1FF00}`)).toBe("#F1FF00");
  });
});

describe("mostUsedCssColor", () => {
  it("counts brand colours across formats, ignoring black, white and greys", () => {
    const css = `a{color:#00ff00}b{background:rgb(0,255,0)}c{color:#0f0}d{color:#ff0000}e{color:#ff0000}f{color:#fff}g{color:#fff}h{color:#fff}i{color:#fff}`;
    expect(mostUsedCssColor(css)).toBe("#00FF00");
  });
  it("breaks ties by first seen", () => {
    expect(mostUsedCssColor(`a{color:#ff0000}b{color:#00ff00}c{color:#00ff00}d{color:#ff0000}`)).toBe("#FF0000");
  });

  // Live check 12 Dec 2026: sunwaves.ro (an "under construction" page) came out #2563EB from one spinner.
  it("needs a colour used at least twice", () => {
    expect(mostUsedCssColor(`.loader{border-top-color:#2563eb}body{color:#1f2937}`)).toBeNull();
    expect(mostUsedCssColor("")).toBeNull();
  });

  // Live check 12 Dec 2026: rockstadtextremefest.ro came out #FF6900, WordPress's core "luminous vivid
  // orange" repeated in the preset gradients every WordPress page prints.
  it("ignores WordPress core preset colours and gradients but keeps theme presets", () => {
    const css = `body{--wp--preset--color--luminous-vivid-orange: #ff6900;--wp--preset--color--vivid-red: #cf2e2e;
      --wp--preset--gradient--luminous-vivid-orange-to-vivid-red: linear-gradient(135deg,rgba(255,105,0,1) 0%,rgb(207,46,46) 100%);
      --wp--preset--gradient--luminous-vivid-amber-to-luminous-vivid-orange: linear-gradient(135deg,rgba(252,185,0,1) 0%,rgba(255,105,0,1) 100%);
      --wp--preset--color--text-link: #9e0000;}
      a{color:#9e0000}`;
    expect(mostUsedCssColor(css)).toBe("#9E0000");
  });
});

describe("brandingColor", () => {
  it("reads primary, then accent, skipping non-brand ones", () => {
    expect(brandingColor({ colors: { primary: "#F1FF55", accent: "#FF0000" } })).toBe("#F1FF55");
    expect(brandingColor({ colors: { primary: "#000000", accent: "rgb(0,255,0)" } })).toBe("#00FF00");
    expect(brandingColor({ colors: { primary: 3 } })).toBeNull();
    expect(brandingColor(undefined)).toBeNull();
  });
});

describe("inlineCss", () => {
  it("joins <style> blocks and style attributes", () => {
    const css = inlineCss(`<style>a{color:#00ff00}</style><div style="color:#ff0000"></div>`);
    expect(css).toContain("a{color:#00ff00}");
    expect(css).toContain("x{color:#ff0000}");
  });
});

describe("pickBrandColor", () => {
  const branding = { colors: { primary: "#FF00AA" } };
  it("theme-color first", () => {
    const html = `<meta name="theme-color" content="#00ff00"><style>:root{--brand:#ff0000}</style>`;
    expect(pickBrandColor({ html, branding })).toEqual({ hex: "#00FF00", from: "theme-color" });
  });
  it("then a brand-named variable, inline or in linked CSS", () => {
    expect(pickBrandColor({ html: `<style>:root{--brand:#ff0000}</style>`, branding })).toEqual({ hex: "#FF0000", from: "css-var" });
    expect(pickBrandColor({ html: "<p>x</p>", css: `:root{--accent:#F1FF00}`, branding })).toEqual({ hex: "#F1FF00", from: "css-var" });
  });
  it("then the scraper's branding colours", () => {
    expect(pickBrandColor({ html: "<p>x</p>", css: "a{color:#00ff00}b{color:#00ff00}", branding })).toEqual({ hex: "#FF00AA", from: "branding" });
  });
  it("then the most used colour", () => {
    expect(pickBrandColor({ css: "a{color:#00ff00}b{color:#00ff00}" })).toEqual({ hex: "#00FF00", from: "css" });
  });
  it("null when nothing is brand-like", () => {
    expect(pickBrandColor({ html: `<meta name="theme-color" content="#000"><style>a{color:#fff}</style>` })).toBeNull();
    expect(pickBrandColor({})).toBeNull();
  });
});
