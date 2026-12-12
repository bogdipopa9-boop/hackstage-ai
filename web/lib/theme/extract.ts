import * as cheerio from "cheerio";
import { firecrawlApiKey } from "@/lib/env";

export type SiteSignals = {
  url: string;
  ok: boolean;
  screenshotUrl?: string;
  branding?: unknown;
  fontsFromCss: { family: string; srcUrl?: string }[];
  title?: string;
  description?: string;
  ogImage?: string;
  logoUrl?: string;
};

/** Parses @font-face rules in <style> blocks and Google Fonts <link>s. */
export function fontsFromCss(html: string): { family: string; srcUrl?: string }[] {
  const out: { family: string; srcUrl?: string }[] = [];
  const seen = new Set<string>();
  const push = (family: string, srcUrl?: string) => {
    const key = `${family}|${srcUrl ?? ""}`;
    if (!family || seen.has(key)) return;
    seen.add(key);
    out.push(srcUrl ? { family, srcUrl } : { family });
  };
  const $ = cheerio.load(html);
  $("style").each((_, el) => {
    const css = $(el).text();
    for (const m of css.matchAll(/@font-face\s*\{([^}]*)\}/gi)) {
      const body = m[1];
      const fam = /font-family\s*:\s*([^;]+)/i.exec(body)?.[1]?.trim().replace(/^["']|["']$/g, "");
      const src = /url\(\s*["']?([^"')]+)["']?\s*\)/i.exec(body)?.[1];
      if (fam) push(fam, src);
    }
  });
  $("link[href]").each((_, el) => {
    const href = $(el).attr("href") ?? "";
    if (!/fonts\.googleapis\.com\/css/i.test(href)) return;
    try {
      const u = new URL(href, "https://x.invalid");
      for (const f of u.searchParams.getAll("family")) {
        push(f.split(":")[0].replace(/\+/g, " "), href);
      }
    } catch {
      /* ignore bad href */
    }
  });
  return out;
}

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

/** Scrapes a festival site via Firecrawl. Never throws; ok=false on any failure. */
export async function extractSite(url: string): Promise<SiteSignals> {
  const fail: SiteSignals = { url, ok: false, fontsFromCss: [] };
  try {
    const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${firecrawlApiKey()}` },
      body: JSON.stringify({
        url,
        formats: ["branding", "screenshot", "rawHtml"],
        onlyMainContent: false,
        // Spec 06 says 30000, but we abort at 20 s (below), so let Firecrawl give up first.
        timeout: 18000,
      }),
      // Leaves room for Claude + fonts inside the route's 60 s maxDuration (see generate.ts).
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return fail;
    const json = (await res.json()) as { success?: boolean; data?: Record<string, unknown> };
    const data = json.data;
    if (!data) return fail;
    const branding = data.branding as Record<string, unknown> | undefined;
    const colors = branding?.colors as Record<string, unknown> | undefined;
    const hasColors = !!colors && Object.values(colors).some((v) => typeof v === "string" && v);
    const meta = (data.metadata ?? {}) as Record<string, unknown>;
    const images = (branding?.images ?? {}) as Record<string, unknown>;
    const rawHtml = str(data.rawHtml);
    return {
      url,
      ok: hasColors,
      screenshotUrl: str(data.screenshot),
      branding,
      fontsFromCss: rawHtml ? fontsFromCss(rawHtml) : [],
      title: str(meta.title),
      description: str(meta.description),
      ogImage: str(meta.ogImage) ?? str(images.ogImage),
      logoUrl: str(branding?.logo) ?? str(images.logo),
    };
  } catch {
    return fail;
  }
}
