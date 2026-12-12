import * as cheerio from "cheerio";
import { firecrawlApiKey } from "@/lib/env";
import { pickBrandColor, themeColorFromHtml, type PickedColor } from "./brand-color";

/**
 * What a festival website gives the branding (12 Dec 2026: only a logo and one colour).
 * Saved as festivals.theme_source for debugging.
 */
export type SiteSignals = {
  url: string;
  /** True when the page itself could be read (its HTML or the scraper's branding). */
  ok: boolean;
  via?: "firecrawl" | "fetch";
  screenshotUrl?: string;
  branding?: unknown;
  title?: string;
  description?: string;
  ogImage?: string;
  logoUrl?: string;
  logoFrom?: "branding" | "img" | "apple-touch-icon" | "icon";
  color?: PickedColor;
};

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

/** https (or http) URLs on a public host only: no IP literals, localhost or internal names. */
export function isPublicWebUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.toLowerCase();
    if (host === "localhost" || /\.(local|internal|localhost)$/.test(host)) return false;
    if (/^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[")) return false;
    return host.includes(".");
  } catch {
    return false;
  }
}

function absolute(href: string | undefined, base: string): string | undefined {
  if (!href || href.startsWith("data:")) return undefined;
  try {
    const u = new URL(href, base).toString();
    return isPublicWebUrl(u) ? u : undefined;
  } catch {
    return undefined;
  }
}

/** Largest declared size of a <link sizes="180x180">, 0 when missing or "any". */
function linkSize(sizes: string | undefined): number {
  if (!sizes) return 0;
  return Math.max(0, ...sizes.split(/\s+/).map((s) => parseInt(s.split("x")[0], 10) || 0));
}

const LOGO_WORD = /logo/i;
/** Logos of other brands: sponsors, partners, app stores, payment badges. */
const NOT_OURS = /sponsor|partner|footer|app-?store|google-?play|payment|visa|mastercard|social/i;

/**
 * The site's own logo from its HTML: an <img> marked as a logo (in the header first), then the
 * largest apple-touch-icon, then a large or SVG favicon. og:image is never used: it is a banner
 * photo, and the festival name in the UI font reads better than a photo squeezed into the logo box.
 */
export function logoFromHtml(html: string, pageUrl: string): { url: string; from: "img" | "apple-touch-icon" | "icon" } | null {
  const $ = cheerio.load(html);
  const marked = ($el: ReturnType<typeof $>) => {
    const own = [$el.attr("src"), $el.attr("alt"), $el.attr("class"), $el.attr("id")].join(" ");
    const parents = $el
      .parents()
      .toArray()
      .slice(0, 3)
      .map((p) => `${$(p).attr("class") ?? ""} ${$(p).attr("id") ?? ""}`)
      .join(" ");
    return { logo: LOGO_WORD.test(own) || LOGO_WORD.test(parents), foreign: NOT_OURS.test(own) || NOT_OURS.test(parents) };
  };
  const pick = (scope: string) => {
    for (const el of $(scope).toArray()) {
      const { logo, foreign } = marked($(el));
      if (!logo || foreign || $(el).parents("footer").length) continue;
      const src = absolute($(el).attr("src") ?? $(el).attr("data-src"), pageUrl);
      if (src) return src;
    }
    return undefined;
  };
  const img = pick("header img, nav img") ?? pick("img");
  if (img) return { url: img, from: "img" };

  const touch = $('link[rel~="apple-touch-icon" i], link[rel~="apple-touch-icon-precomposed" i]')
    .toArray()
    .sort((a, b) => linkSize($(b).attr("sizes")) - linkSize($(a).attr("sizes")))
    .map((el) => absolute($(el).attr("href"), pageUrl))
    .find(Boolean);
  if (touch) return { url: touch, from: "apple-touch-icon" };

  const icon = $('link[rel~="icon" i]')
    .toArray()
    .filter((el) => /svg/i.test($(el).attr("type") ?? $(el).attr("href") ?? "") || linkSize($(el).attr("sizes")) >= 96)
    .sort((a, b) => linkSize($(b).attr("sizes")) - linkSize($(a).attr("sizes")))
    .map((el) => absolute($(el).attr("href"), pageUrl))
    .find(Boolean);
  return icon ? { url: icon, from: "icon" } : null;
}

/** Up to `max` linked stylesheets (public http(s) URLs only). */
export function stylesheetUrls(html: string, pageUrl: string, max = 4): string[] {
  const $ = cheerio.load(html);
  const out: string[] = [];
  for (const el of $('link[rel~="stylesheet" i][href]').toArray()) {
    const href = $(el).attr("href") ?? "";
    if (/fonts\.googleapis\.com/i.test(href)) continue;
    const u = absolute(href, pageUrl);
    if (u && !out.includes(u)) out.push(u);
    if (out.length >= max) break;
  }
  return out;
}

const CSS_MAX_BYTES = 600_000;

async function fetchText(url: string, ms: number): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { "User-Agent": "Mozilla/5.0 (compatible; CrowdCut/1.0)" } });
  if (!res.ok) return "";
  return (await res.text()).slice(0, CSS_MAX_BYTES);
}

/** The linked stylesheets' text, fetched in parallel (5 s budget); failures count as empty. */
export async function fetchStylesheets(urls: readonly string[]): Promise<string> {
  const texts = await Promise.all(urls.map((u) => fetchText(u, 5000).catch(() => "")));
  return texts.join("\n");
}

type RawPage = {
  url: string;
  via: "firecrawl" | "fetch";
  html?: string;
  branding?: Record<string, unknown>;
  screenshotUrl?: string;
  title?: string;
  description?: string;
  ogImage?: string;
};

/**
 * Logo + colour from a fetched page. Linked stylesheets are fetched only when the HTML has no
 * brand-like theme-color. `loadCss` is injected in tests.
 */
export async function readSignals(page: RawPage, loadCss: (urls: string[]) => Promise<string> = fetchStylesheets): Promise<SiteSignals> {
  const { url, html, branding } = page;
  const images = (branding?.images ?? {}) as Record<string, unknown>;
  const brandLogo = absolute(str(branding?.logo) ?? str(images.logo), url);
  const htmlLogo = !brandLogo && html ? logoFromHtml(html, url) : null;

  let css = "";
  if (html && !themeColorFromHtml(html)) css = await loadCss(stylesheetUrls(html, url));
  const color = pickBrandColor({ html, css, branding }) ?? undefined;

  const $ = html ? cheerio.load(html) : null;
  const ogImage = page.ogImage ?? absolute($?.('meta[property="og:image"]').attr("content"), url);
  return {
    url,
    ok: !!html || !!branding,
    via: page.via,
    screenshotUrl: page.screenshotUrl,
    branding,
    title: page.title ?? (str($?.("title").first().text().trim()) || undefined),
    description: page.description ?? str($?.('meta[name="description"]').attr("content")),
    ogImage,
    logoUrl: brandLogo ?? htmlLogo?.url,
    logoFrom: brandLogo ? "branding" : htmlLogo?.from,
    color,
  };
}

async function viaFirecrawl(url: string): Promise<RawPage | null> {
  const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${firecrawlApiKey()}` },
    body: JSON.stringify({
      url,
      // The screenshot only feeds the LLM colour fallback (lib/theme/generate.ts).
      formats: ["branding", "screenshot", "rawHtml"],
      onlyMainContent: false,
      timeout: 18000,
    }),
    // Leaves room for the stylesheets and the LLM fallback inside the route's 60 s maxDuration.
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { data?: Record<string, unknown> };
  const data = json.data;
  if (!data || (!str(data.rawHtml) && !data.branding)) return null;
  const meta = (data.metadata ?? {}) as Record<string, unknown>;
  const branding = data.branding as Record<string, unknown> | undefined;
  const images = (branding?.images ?? {}) as Record<string, unknown>;
  return {
    url,
    via: "firecrawl",
    html: str(data.rawHtml),
    branding,
    screenshotUrl: str(data.screenshot),
    title: str(meta.title),
    description: str(meta.description),
    ogImage: str(meta.ogImage) ?? str(images.ogImage),
  };
}

/** Plain GET of the page (no JavaScript): the fallback when Firecrawl is not set up or fails. */
async function viaFetch(url: string): Promise<RawPage | null> {
  if (!isPublicWebUrl(url)) return null;
  const html = await fetchText(url, 10_000);
  return html ? { url, via: "fetch", html } : null;
}

/** Reads a festival site (Firecrawl, else a plain fetch) for its logo and colour. Never throws; ok=false on failure. */
export async function extractSite(url: string): Promise<SiteSignals> {
  const fail: SiteSignals = { url, ok: false };
  try {
    const page = (await viaFirecrawl(url).catch(() => null)) ?? (await viaFetch(url).catch(() => null));
    return page ? await readSignals(page) : fail;
  } catch {
    return fail;
  }
}
