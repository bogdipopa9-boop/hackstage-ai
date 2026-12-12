import { readFile, copyFile } from "node:fs/promises";
import { extname, basename } from "node:path";
import { chromium } from "playwright";
import { emptySignals } from "./playwright.js";
import type { ColorStat, RawSignals } from "../types.js";

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

/**
 * Fallback extractor: nothing to scrape, just an uploaded logo and/or banner.
 * Pulls dominant colors from the images (canvas in headless Chromium, so no
 * native image library is needed). Fonts are left for the normalizer to pick.
 */
export async function extractFromUploads(
  name: string,
  files: { logo?: string; banner?: string },
  outDir: string,
): Promise<RawSignals> {
  const base = emptySignals(`uploads:${name}`, "uploads");
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext();
    await ctx.addInitScript("window.__name = (f) => f;");
    const page = await ctx.newPage();
    await page.evaluate("window.__name = (f) => f;");
    const result: RawSignals = { ...base, title: name, uploads: {} };
    for (const kind of ["logo", "banner"] as const) {
      const path = files[kind];
      if (!path) continue;
      const mime = MIME[extname(path).toLowerCase()] ?? "image/png";
      const dataUrl = `data:${mime};base64,${(await readFile(path)).toString("base64")}`;
      const colors = await page.evaluate(dominantColors, dataUrl);
      const copy = `${outDir}/${kind}${extname(path) || ".png"}`;
      await copyFile(path, copy);
      result.uploads![kind] = copy;
      result.uploads![`${kind}Colors`] = colors;
    }
    if (result.uploads!.banner) result.heroImages = [result.uploads!.banner];
    if (result.uploads!.logo) result.logo = { src: result.uploads!.logo, alt: basename(result.uploads!.logo) };
    // The banner sets the overall mood, the logo sets brand accents.
    result.backgroundColors = result.uploads!.bannerColors ?? result.uploads!.logoColors ?? [];
    result.textColors = result.uploads!.logoColors ?? [];
    result.screenshots = { desktop: result.uploads!.banner ?? result.uploads!.logo };
    result.ok = result.backgroundColors.length > 0;
    if (!result.ok) result.error = "No readable images uploaded";
    return result;
  } catch (err) {
    return { ...base, error: String((err as Error)?.message ?? err) };
  } finally {
    await browser.close();
  }
}

/** Runs in the page: draws the image small and buckets pixels into a coarse palette. */
async function dominantColors(src: string): Promise<ColorStat[]> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const scale = Math.min(1, 160 / Math.max(img.naturalWidth || 160, img.naturalHeight || 160));
  const w = Math.max(1, Math.round((img.naturalWidth || 160) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 160) * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const buckets = new Map<number, { r: number; g: number; b: number; n: number }>();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue; // skip transparent (logos)
    const key = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
    const bk = buckets.get(key) ?? { r: 0, g: 0, b: 0, n: 0 };
    bk.r += px[i];
    bk.g += px[i + 1];
    bk.b += px[i + 2];
    bk.n++;
    buckets.set(key, bk);
  }
  const total = [...buckets.values()].reduce((a, b) => a + b.n, 0) || 1;
  const hx = (v: number) => Math.round(v).toString(16).padStart(2, "0");
  return [...buckets.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, 10)
    .map((b) => ({
      hex: `#${hx(b.r / b.n)}${hx(b.g / b.n)}${hx(b.b / b.n)}`.toUpperCase(),
      weight: Math.round((b.n / total) * 1000) / 1000,
    }));
}
