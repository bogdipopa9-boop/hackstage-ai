import { chromium, type Browser, type Page } from "playwright";
import type { RawSignals } from "../types.js";

/**
 * Extractor (primary): loads the site in headless Chromium and reads the
 * real computed styles. Returns RawSignals plus screenshots written to outDir.
 */
export async function extractWithPlaywright(
  url: string,
  outDir: string,
  opts: { timeoutMs?: number; browser?: Browser } = {},
): Promise<RawSignals> {
  const timeout = opts.timeoutMs ?? 30_000;
  const browser = opts.browser ?? (await chromium.launch());
  const base: RawSignals = emptySignals(url, "playwright");
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      locale: "en-US",
    });
    // tsx/esbuild can wrap functions in a __name() helper that doesn't exist in the page.
    await ctx.addInitScript("window.__name = (f) => f;");
    const page = await ctx.newPage();
    await gotoSettled(page, url, timeout);
    await dismissCookieBanner(page);
    await page.waitForTimeout(800); // let hero animations / fonts settle

    const data = await page.evaluate(collectInPage);
    const desktop = `${outDir}/screenshot-desktop.png`;
    await page.screenshot({ path: desktop });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(600);
    const mobile = `${outDir}/screenshot-mobile.png`;
    await page.screenshot({ path: mobile });
    await ctx.close();

    const ok = data.backgroundColors.length > 0 && data.textStyles.length > 0;
    return {
      ...base,
      ...data,
      finalUrl: page.url(),
      ok,
      error: ok ? undefined : "Page loaded but looked empty (blocked or bot wall?)",
      screenshots: { desktop, mobile },
    };
  } catch (err) {
    return { ...base, ok: false, error: String((err as Error)?.message ?? err) };
  } finally {
    if (!opts.browser) await browser.close();
  }
}

export function emptySignals(url: string, method: RawSignals["method"]): RawSignals {
  return {
    url,
    finalUrl: url,
    method,
    ok: false,
    extractedAt: new Date().toISOString(),
    heroImages: [],
    backgroundColors: [],
    textColors: [],
    borderColors: [],
    textStyles: [],
    fontUsage: [],
    fontFaces: [],
    fontFiles: [],
    ctas: [],
    cssVariables: {},
    screenshots: {},
  };
}

async function gotoSettled(page: Page, url: string, timeout: number) {
  try {
    await page.goto(url, { waitUntil: "networkidle", timeout });
  } catch {
    // Some sites never go network-idle (analytics, video). "load" is enough.
    await page.goto(url, { waitUntil: "load", timeout });
  }
}

/** Best effort: click an obvious "accept" button so the banner doesn't pollute colors. */
async function dismissCookieBanner(page: Page) {
  const labels = /^(accept( all)?|allow( all)?|agree|i agree|ok|got it|accepta(ți)?( tot)?|sunt de acord)$/i;
  try {
    const buttons = page.locator("button, a[role=button], [role=button]");
    const n = Math.min(await buttons.count(), 60);
    for (let i = 0; i < n; i++) {
      const b = buttons.nth(i);
      const text = ((await b.innerText({ timeout: 300 }).catch(() => "")) || "").trim();
      if (labels.test(text) && (await b.isVisible().catch(() => false))) {
        await b.click({ timeout: 1500 }).catch(() => {});
        return;
      }
    }
  } catch {
    /* ignore */
  }
}

/**
 * Runs inside the page. Must be self-contained (no closures over Node code).
 */
function collectInPage() {
  const toHex = (c: string): string | null => {
    const m = c.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/);
    if (!m) return null;
    let a = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    if (a < 0.5) return null; // ignore mostly transparent paints
    const h = (v: string) => Math.round(parseFloat(v)).toString(16).padStart(2, "0");
    return `#${h(m[1])}${h(m[2])}${h(m[3])}`.toUpperCase();
  };
  const add = (map: Map<string, number>, key: string | null, w: number) => {
    if (!key || w <= 0) return;
    map.set(key, (map.get(key) ?? 0) + w);
  };
  const top = (map: Map<string, number>, n: number) => {
    const total = [...map.values()].reduce((a, b) => a + b, 0) || 1;
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([k, v]) => ({ hex: k, weight: Math.round((v / total) * 1000) / 1000 }));
  };
  const firstFamily = (f: string) => f.split(",")[0].trim().replace(/^["']|["']$/g, "");
  const abs = (u: string | null | undefined) => {
    if (!u) return undefined;
    try {
      return new URL(u, location.href).href;
    } catch {
      return undefined;
    }
  };
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const docH = Math.min(document.documentElement.scrollHeight, vh * 6);

  const bg = new Map<string, number>();
  const fg = new Map<string, number>();
  const border = new Map<string, number>();
  const fonts = new Map<string, number>();
  const heroes: { src: string; area: number }[] = [];

  const all = Array.from(document.body.querySelectorAll<HTMLElement>("*")).slice(0, 4000);
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > docH) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || parseFloat(cs.opacity) < 0.1) continue;
    const visW = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
    const visH = Math.max(0, Math.min(r.bottom, docH) - Math.max(r.top, 0));
    // Above-the-fold pixels count triple: that's what people remember.
    const foldBoost = r.top < vh ? 3 : 1;
    add(bg, toHex(cs.backgroundColor), visW * visH * foldBoost);
    if (parseFloat(cs.borderTopWidth) > 0) add(border, toHex(cs.borderTopColor), r.width + r.height);

    const ownText = Array.from(el.childNodes)
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent ?? "")
      .join("")
      .trim();
    if (ownText.length > 0) {
      add(fg, toHex(cs.color), ownText.length * foldBoost);
      fonts.set(
        `${firstFamily(cs.fontFamily)}|${cs.fontWeight}`,
        (fonts.get(`${firstFamily(cs.fontFamily)}|${cs.fontWeight}`) ?? 0) + ownText.length,
      );
    }
    if (el.tagName === "IMG" && r.top < vh * 1.5) {
      const src = (el as HTMLImageElement).currentSrc || (el as HTMLImageElement).src;
      if (src && r.width * r.height > 40_000) heroes.push({ src, area: r.width * r.height });
    }
    if (cs.backgroundImage.startsWith("url(") && r.top < vh * 1.5 && r.width * r.height > 80_000) {
      const m = cs.backgroundImage.match(/url\(["']?(.*?)["']?\)/);
      if (m) heroes.push({ src: abs(m[1])!, area: r.width * r.height });
    }
  }
  // Include the page canvas itself.
  const bodyCs = getComputedStyle(document.body);
  const htmlCs = getComputedStyle(document.documentElement);
  const bodyBackground = toHex(bodyCs.backgroundColor) ?? toHex(htmlCs.backgroundColor) ?? "#FFFFFF";
  add(bg, bodyBackground, vw * vh);

  const styleOf = (selector: string) => {
    const el = Array.from(document.querySelectorAll<HTMLElement>(selector)).find((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (e.innerText ?? "").trim().length > 0;
    });
    if (!el) return null;
    const cs = getComputedStyle(el);
    return {
      selector,
      fontFamily: cs.fontFamily,
      fontWeight: cs.fontWeight,
      fontSize: cs.fontSize,
      textTransform: cs.textTransform,
      letterSpacing: cs.letterSpacing,
      color: toHex(cs.color) ?? cs.color,
    };
  };
  const textStyles = ["h1", "h2", "h3", "nav a", "p", "body"]
    .map(styleOf)
    .filter((x): x is NonNullable<typeof x> => !!x);

  // CTA candidates
  const ctaEls = Array.from(
    document.querySelectorAll<HTMLElement>(
      "button, a[class*=btn], a[class*=button], a[class*=cta], [role=button], input[type=submit], a[class*=Button], a",
    ),
  ).slice(0, 800);
  const looksLikeButton = (el: HTMLElement) =>
    el.tagName !== "A" ||
    /btn|button|cta/i.test(el.className?.toString() ?? "") ||
    /btn|button|cta/i.test(el.parentElement?.className?.toString() ?? "") ||
    el.getAttribute("role") === "button";
  const ctas = ctaEls
    .map((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const text = (el.innerText || (el as HTMLInputElement).value || "").trim().slice(0, 40);
      // The fill can sit on the element, a gradient, a ::before/::after layer, or a wrapping "button" element.
      const fillOf = (s: CSSStyleDeclaration): string | null => {
        const stop = s.backgroundImage.includes("gradient(") ? s.backgroundImage.match(/rgba?\([^)]*\)/)?.[0] : undefined;
        return toHex(s.backgroundColor) ?? (stop ? toHex(stop) : null);
      };
      const parent = el.parentElement;
      const parentIsButton = !!parent && /btn|button|cta/i.test(parent.className?.toString() ?? "");
      const bgHex =
        fillOf(cs) ??
        fillOf(getComputedStyle(el, "::before")) ??
        fillOf(getComputedStyle(el, "::after")) ??
        (parentIsButton ? fillOf(getComputedStyle(parent!)) ?? fillOf(getComputedStyle(parent!, "::before")) : null);
      if (r.width < 40 || r.height < 20 || r.height > 140 || !text || cs.visibility === "hidden") return null;
      // A plain link only counts as a button if it is painted like one.
      if (!looksLikeButton(el) && !bgHex) return null;
      // Score: filled + saturated + above the fold + reasonably big.
      let score = 0;
      if (bgHex && bgHex !== bodyBackground) score += 3;
      if (bgHex) {
        const n = parseInt(bgHex.slice(1), 16);
        const rr = (n >> 16) & 255, gg = (n >> 8) & 255, bb = n & 255;
        const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb);
        score += ((max - min) / 255) * 3;
      }
      if (r.top < vh) score += 2;
      if (/tick|bilet|buy|get|book|join|register|cump|shop|now/i.test(text)) score += 2;
      score += Math.min(r.width * r.height, 20_000) / 20_000;
      return {
        text,
        tag: el.tagName.toLowerCase(),
        background: bgHex ?? "transparent",
        color: toHex(cs.color) ?? cs.color,
        borderRadius: cs.borderTopLeftRadius,
        paddingX: cs.paddingLeft,
        paddingY: cs.paddingTop,
        border: `${cs.borderTopWidth} ${cs.borderTopStyle} ${toHex(cs.borderTopColor) ?? cs.borderTopColor}`,
        boxShadow: cs.boxShadow,
        fontFamily: cs.fontFamily,
        fontWeight: cs.fontWeight,
        textTransform: cs.textTransform,
        letterSpacing: cs.letterSpacing,
        width: Math.round(r.width),
        height: Math.round(r.height),
        top: Math.round(r.top),
        score: Math.round(score * 100) / 100,
      };
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  // @font-face rules (same-origin sheets only; cross-origin ones throw)
  const fontFaces: { family: string; weight?: string; style?: string; src?: string }[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList | null = null;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules ?? [])) {
      if (rule instanceof CSSFontFaceRule) {
        const s = rule.style;
        const src = s.getPropertyValue("src").match(/url\(["']?(.*?)["']?\)/)?.[1];
        fontFaces.push({
          family: s.getPropertyValue("font-family").replace(/["']/g, "").trim(),
          weight: s.getPropertyValue("font-weight") || undefined,
          style: s.getPropertyValue("font-style") || undefined,
          src: abs(src ? new URL(src, sheet.href ?? location.href).href : undefined),
        });
      }
    }
  }
  document.fonts.forEach((f) => {
    if (f.status === "loaded" && !fontFaces.some((x) => x.family === f.family.replace(/["']/g, ""))) {
      fontFaces.push({ family: f.family.replace(/["']/g, ""), weight: f.weight, style: f.style });
    }
  });
  const fontFiles = performance
    .getEntriesByType("resource")
    .map((e) => e.name)
    .filter((n) => /\.(woff2?|ttf|otf)(\?|$)/i.test(n))
    .slice(0, 20);

  // :root custom properties that look like colors (design tokens are gold)
  const cssVariables: Record<string, string> = {};
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList | null = null;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules ?? [])) {
      if (rule instanceof CSSStyleRule && /^(:root|html|body)$/.test(rule.selectorText)) {
        for (const prop of Array.from(rule.style)) {
          if (!prop.startsWith("--")) continue;
          const v = rule.style.getPropertyValue(prop).trim();
          if (/^#[0-9a-f]{3,8}$|^rgb|^hsl/i.test(v) && Object.keys(cssVariables).length < 60) cssVariables[prop] = v;
        }
      }
    }
  }

  // Logo: an <img>/<svg> in header/nav, or anything with "logo" in it.
  const logoImg =
    document.querySelector<HTMLImageElement>(
      "header img[src*=logo i], header img[alt*=logo i], header img[class*=logo i], nav img[src*=logo i], a[class*=logo i] img, [class*=logo i] img, img[src*=logo i], img[alt*=logo i]",
    ) ?? document.querySelector<HTMLImageElement>("header img, nav img");
  const logoSvg =
    document.querySelector<SVGElement>("header [class*=logo i] svg, a[class*=logo i] svg, [class*=logo i] svg, header svg") ??
    null;
  const logo = logoImg
    ? { src: logoImg.currentSrc || logoImg.src, alt: logoImg.alt }
    : logoSvg && logoSvg.outerHTML.length < 30_000
      ? { svg: logoSvg.outerHTML }
      : undefined;

  const meta = (sel: string) => document.querySelector<HTMLMetaElement>(sel)?.content || undefined;
  const fontUsage = [...fonts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k, v]) => ({ family: k.split("|")[0], weight: Number(k.split("|")[1]) || 400, chars: v }))
    .map(({ family, weight }) => ({ family, weight }));

  return {
    title: document.title || undefined,
    description: meta('meta[name="description"]') ?? meta('meta[property="og:description"]'),
    themeColor: meta('meta[name="theme-color"]'),
    ogImage: abs(meta('meta[property="og:image"]')),
    favicon: abs(
      document.querySelector<HTMLLinkElement>('link[rel~="icon"], link[rel="apple-touch-icon"]')?.getAttribute("href"),
    ),
    logo,
    heroImages: [...new Map(heroes.sort((a, b) => b.area - a.area).map((h) => [h.src, h])).keys()].slice(0, 6),
    backgroundColors: top(bg, 12),
    textColors: top(fg, 8),
    borderColors: top(border, 6),
    bodyBackground,
    bodyColor: toHex(bodyCs.color) ?? undefined,
    textStyles,
    fontUsage,
    fontFaces: fontFaces.slice(0, 20),
    fontFiles,
    ctas,
    cssVariables,
  };
}
