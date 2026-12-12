import { writeFile } from "node:fs/promises";
import { emptySignals } from "./playwright.js";
import type { RawSignals } from "../types.js";

/**
 * Extractor (backup): Firecrawl's hosted browser. Used only when Playwright
 * can't load a site and FIRECRAWL_API_KEY is set. It gives us its own
 * "branding" pick instead of raw computed styles, so we keep it as-is and let
 * the normalizer read it.
 */
export async function extractWithFirecrawl(url: string, outDir: string): Promise<RawSignals> {
  const base = emptySignals(url, "firecrawl");
  const key = process.env.FIRECRAWL_API_KEY;
  if (!key) return { ...base, error: "FIRECRAWL_API_KEY not set" };
  try {
    const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ url, formats: ["branding", "screenshot"], onlyMainContent: false, timeout: 30000 }),
    });
    if (!res.ok) return { ...base, error: `Firecrawl HTTP ${res.status}: ${(await res.text()).slice(0, 300)}` };
    const json = (await res.json()) as { data?: Record<string, any> };
    const d = json.data ?? {};
    const branding = d.branding ?? {};

    let desktop: string | undefined;
    if (typeof d.screenshot === "string") {
      const img = await fetch(d.screenshot);
      if (img.ok) {
        desktop = `${outDir}/screenshot-desktop.png`;
        await writeFile(desktop, Buffer.from(await img.arrayBuffer()));
      }
    }
    const colors: Record<string, string> = branding.colors ?? {};
    const toStat = (hex: string, weight: number) => ({ hex: hex.toUpperCase(), weight });
    return {
      ...base,
      ok: Object.keys(colors).length > 0,
      error: Object.keys(colors).length ? undefined : "Firecrawl returned no colors",
      title: d.metadata?.title,
      description: d.metadata?.description,
      ogImage: d.metadata?.ogImage ?? branding.images?.ogImage,
      favicon: branding.images?.favicon,
      logo: branding.logo || branding.images?.logo ? { src: branding.logo ?? branding.images?.logo } : undefined,
      bodyBackground: colors.background,
      bodyColor: colors.textPrimary,
      backgroundColors: colors.background ? [toStat(colors.background, 1)] : [],
      textColors: colors.textPrimary ? [toStat(colors.textPrimary, 1)] : [],
      fontUsage: (branding.fonts ?? []).map((f: any) => ({ family: f.family, weight: 400 })),
      screenshots: { desktop },
      firecrawlBranding: branding,
    };
  } catch (err) {
    return { ...base, error: String((err as Error)?.message ?? err) };
  }
}
