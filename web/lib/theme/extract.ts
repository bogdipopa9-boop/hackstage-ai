import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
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
      // Lazy loaders keep a data: placeholder in src and the real file in data-src.
      const src = ["src", "data-src", "data-lazy-src"].map((a) => absolute($(el).attr(a), pageUrl)).find(Boolean);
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
const MAX_REDIRECTS = 5;

/** Every IP address a hostname resolves to. Injected in tests so they never hit DNS. */
export type HostResolver = (host: string) => Promise<string[]>;

export const dnsResolver: HostResolver = async (host) => (await lookup(host, { all: true })).map((a) => a.address);

function v4Private(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || // 0.0.0.0/8 "this network"
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT 100.64/10
    (a === 169 && b === 254) || // link-local, cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && ip.split(".")[2] === "0") || // 192.0.0/24 IETF protocol assignments
    (a === 198 && (b === 18 || b === 19)) || // benchmarking 198.18/15
    a >= 224 // multicast, reserved, broadcast
  );
}

/** The 8 hextets of an IPv6 address (a dotted IPv4 tail is folded into the last two), or null. */
function v6Hextets(ip: string): number[] | null {
  let s = ip.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  const v4Tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(s)?.[1];
  if (v4Tail) {
    const [a, b, c, d] = v4Tail.split(".").map(Number);
    s = s.slice(0, -v4Tail.length) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  const parts = [...head, ...Array<string>(Math.max(0, fill)).fill("0"), ...tail].map((h) => parseInt(h, 16));
  return parts.length === 8 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffff) ? parts : null;
}

/**
 * True for an address a server-side fetch must never reach: loopback, private, link-local, CGNAT,
 * unique-local, multicast, unspecified, and IPv4-mapped / -compatible / NAT64 forms of those.
 * Anything that does not parse counts as private.
 */
export function isPrivateAddress(ip: string): boolean {
  const kind = isIP(ip.replace(/^\[|\]$/g, "").split("%")[0]);
  if (kind === 4) return v4Private(ip);
  if (kind !== 6) return true;
  const h = v6Hextets(ip);
  if (!h) return true;
  const embeddedV4 = () => `${h[6] >> 8}.${h[6] & 0xff}.${h[7] >> 8}.${h[7] & 0xff}`;
  if (h.slice(0, 6).every((x) => x === 0)) return h[6] === 0 && h[7] <= 1 ? true : v4Private(embeddedV4()); // ::, ::1, ::a.b.c.d
  if (h.slice(0, 5).every((x) => x === 0) && h[5] === 0xffff) return v4Private(embeddedV4()); // ::ffff:a.b.c.d
  if (h[0] === 0x64 && h[1] === 0xff9b && h.slice(2, 6).every((x) => x === 0)) return v4Private(embeddedV4()); // NAT64
  if ((h[0] & 0xfe00) === 0xfc00) return true; // unique-local fc00::/7
  if ((h[0] & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
  if ((h[0] & 0xff00) === 0xff00) return true; // multicast
  return false;
}

/** The URL is public (isPublicWebUrl) and its host resolves only to public addresses. */
async function resolvesPublic(url: string, resolve: HostResolver, signal: AbortSignal): Promise<boolean> {
  if (!isPublicWebUrl(url)) return false;
  const aborted = new Promise<never>((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
  aborted.catch(() => {});
  const addresses = await Promise.race([resolve(new URL(url).hostname), aborted]);
  return addresses.length > 0 && !addresses.some(isPrivateAddress);
}

/** The body as text, reading at most `max` bytes (the rest is never downloaded). */
async function cappedText(res: Response, max: number): Promise<string> {
  if (!res.body) return (await res.text()).slice(0, max);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < max) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return new TextDecoder().decode(all.subarray(0, max));
}

/**
 * GET of a URL an organizer typed (or a stylesheet it links), guarded against SSRF: redirects are
 * followed by hand (at most 5) and every hop must be a public http(s) URL whose host resolves only to
 * public addresses. "" on any failure, a non-2xx answer or a blocked hop. Body capped at 600 kB.
 * (The check and the connection resolve the name separately; a DNS-rebinding race is not covered.)
 */
export async function fetchText(url: string, ms: number, resolve: HostResolver = dnsResolver): Promise<string> {
  const signal = AbortSignal.timeout(ms);
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await resolvesPublic(current, resolve, signal))) return "";
    const res = await fetch(current, {
      signal,
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CrowdCut/1.0)" },
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      await res.body?.cancel().catch(() => {});
      if (!location) return "";
      current = new URL(location, current).toString();
      continue;
    }
    if (!res.ok) return "";
    return cappedText(res, CSS_MAX_BYTES);
  }
  return "";
}

/** The linked stylesheets' text, fetched in parallel (5 s budget); failures count as empty. */
export async function fetchStylesheets(urls: readonly string[], resolve: HostResolver = dnsResolver): Promise<string> {
  const texts = await Promise.all(urls.map((u) => fetchText(u, 5000, resolve).catch(() => "")));
  return texts.join("\n");
}

export type RawPage = {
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
export async function readSignals(page: RawPage, loadCss: (urls: string[]) => Promise<string> = (urls) => fetchStylesheets(urls)): Promise<SiteSignals> {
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
async function viaFetch(url: string, resolve: HostResolver): Promise<RawPage | null> {
  if (!isPublicWebUrl(url)) return null;
  const html = await fetchText(url, 10_000, resolve);
  return html ? { url, via: "fetch", html } : null;
}

/**
 * Reads a festival site (Firecrawl, else a plain fetch) for its logo and colour. Never throws;
 * ok=false on failure. `resolve` (DNS for the SSRF check) is injected in tests.
 */
export async function extractSite(url: string, resolve: HostResolver = dnsResolver): Promise<SiteSignals> {
  const fail: SiteSignals = { url, ok: false };
  if (!isPublicWebUrl(url)) return fail;
  try {
    const page = (await viaFirecrawl(url).catch(() => null)) ?? (await viaFetch(url, resolve).catch(() => null));
    return page ? await readSignals(page, (urls) => fetchStylesheets(urls, resolve)) : fail;
  } catch {
    return fail;
  }
}
