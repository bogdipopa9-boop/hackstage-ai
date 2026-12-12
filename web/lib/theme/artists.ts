// Line-up extraction from the festival website (added 12 Dec, best effort, never blocking):
// Firecrawl reads the homepage, we pick the line-up page from its links, Firecrawl reads that page,
// Claude lists the artists with one tool call, zod validates. Photos are only ever URLs found on the
// scraped page (Claude points at numbered [image N] markers; it never writes a URL).

import Anthropic from "@anthropic-ai/sdk";
import * as cheerio from "cheerio";
import { z } from "zod";
import { buildArtists, isHttpsUrl, MAX_ARTISTS, mergeArtists, parseArtists, type Artist } from "@/lib/artists";
import { saveFestivalArtists } from "@/lib/data/festivals";
import { anthropicApiKey, anthropicModel, firecrawlApiKey } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/** Per Firecrawl call; two calls + Claude stay inside a 60 s function. */
const FIRECRAWL_MS = 15_000;
const CLAUDE_MS = 25_000;
/** Page text sent to Claude (~15k tokens). */
const MAX_MARKDOWN_CHARS = 60_000;
const MAX_IMAGES = 400;

export type ScrapedPage = {
  /** Final URL (after redirects). */
  url: string;
  markdown: string;
  html: string;
  links: string[];
};

export type Scraper = (url: string, formats: ("markdown" | "html" | "links")[]) => Promise<ScrapedPage | null>;

// ---------- picking the line-up page ----------

export type PageLink = { url: string; text: string };

const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const KEYWORDS: { re: RegExp; weight: number; exact: RegExp }[] = [
  { re: /line[\s_-]?up/, weight: 30, exact: /^line-?up$/ },
  // artists, artist, artiști (folded to artisti), artistes
  { re: /\bartist/, weight: 20, exact: /^artist(s|i|es)?$/ },
  { re: /\bprogram/, weight: 10, exact: /^program(me|ul)?$/ },
];

const ID_SEGMENT = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d{3,}|[0-9a-f]{12,})$/i;
const LANG_SEGMENT = /^[a-z]{2}(?:-[a-z]{2})?$/;
const FILE_EXT = /\.(?:pdf|jpe?g|png|webp|gif|svg|mp4|zip|ics)$/i;

const bareHost = (h: string) => h.toLowerCase().replace(/^www\./, "");

function sameSite(a: URL, b: URL): boolean {
  const x = bareHost(a.hostname);
  const y = bareHost(b.hostname);
  return x === y || x.endsWith(`.${y}`) || y.endsWith(`.${x}`);
}

const withoutHash = (u: URL) => `${u.origin}${u.pathname.replace(/\/+$/, "")}${u.search}`;

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Score of one link as "the line-up page" (0 = not a candidate). */
export function lineupScore(link: PageLink, home: URL): number {
  let u: URL;
  try {
    u = new URL(link.url, home);
  } catch {
    return 0;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return 0;
  if (!sameSite(u, home) || FILE_EXT.test(u.pathname)) return 0;
  if (withoutHash(u) === withoutHash(home)) return 0;
  const path = fold(safeDecode(u.pathname));
  const text = fold(link.text);
  let score = 0;
  for (const k of KEYWORDS) {
    if (k.re.test(path)) score += k.weight;
    if (k.re.test(text)) score += k.weight;
  }
  if (score === 0) return 0;
  const segments = path.split("/").filter(Boolean);
  const meaningful = segments.filter((s, i) => !(i === 0 && LANG_SEGMENT.test(s)));
  score -= 4 * Math.max(0, meaningful.length - 1);
  const last = meaningful[meaningful.length - 1] ?? "";
  if (ID_SEGMENT.test(last)) score -= 25; // one artist's page, not the list
  if (KEYWORDS.some((k) => k.exact.test(last))) score += 5;
  if (u.search) score -= 3;
  return Math.max(0, score);
}

/** The best line-up / artists / program link on the homepage, or null (then the homepage is used). */
export function pickLineupUrl(homeUrl: string, links: PageLink[]): string | null {
  let home: URL;
  try {
    home = new URL(homeUrl);
  } catch {
    return null;
  }
  let best: { url: string; score: number } | null = null;
  for (const link of links) {
    const score = lineupScore(link, home);
    if (score <= 0) continue;
    const url = new URL(link.url, home);
    url.hash = "";
    const href = url.toString();
    if (!best || score > best.score || (score === best.score && href.length < best.url.length)) {
      best = { url: href, score };
    }
  }
  return best?.url ?? null;
}

/** ![alt](src "title"), also when it sits inside a link's text. */
const MD_IMAGE = /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
/** [text](href) that is not an image; the text may hold an image ([![photo](src) Name](href)). */
const MD_LINK = /(?<!!)\[((?:[^[\]]|\[[^\]]*\])*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;

/** Links with their text from the markdown, plus Firecrawl's plain link list (no text). */
export function pageLinks(page: Pick<ScrapedPage, "markdown" | "links">): PageLink[] {
  const out: PageLink[] = [];
  // Bounded: the link regex is roughly quadratic on bracket-heavy text.
  for (const m of page.markdown.slice(0, 2 * MAX_MARKDOWN_CHARS).matchAll(MD_LINK)) {
    out.push({ url: m[2], text: m[1].replace(MD_IMAGE, " ").replace(/\s+/g, " ").trim() });
  }
  for (const url of page.links) out.push({ url, text: "" });
  return out;
}

// ---------- images on the page ----------

function resolve(src: string | undefined, base: string): string | null {
  const v = src?.trim();
  if (!v || v.startsWith("data:")) return null;
  try {
    const u = new URL(v, base);
    if (u.protocol !== "https:" || /\.(?:svg|ico)$/i.test(u.pathname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** srcset candidate around 640 px wide (sharp on a 250 px card at 2x, not a 4K original). */
export function pickFromSrcset(srcset: string): string | undefined {
  const items = srcset
    .split(/,\s+(?=\S)/)
    .map((part) => {
      const [url, desc = ""] = part.trim().split(/\s+/);
      const w = /^(\d+)w$/.exec(desc);
      const x = /^([\d.]+)x$/.exec(desc);
      return { url, size: w ? Number(w[1]) : x ? Number(x[1]) * 400 : 0 };
    })
    .filter((c) => c.url);
  if (!items.length) return undefined;
  const big = items.filter((c) => c.size >= 600).sort((a, b) => a.size - b.size)[0];
  return (big ?? items.sort((a, b) => b.size - a.size)[0]).url;
}

export type PageImage = { url: string; label: string };

/**
 * Photos on the page in order: markdown images first, then <img>/<source> in the HTML that the
 * markdown didn't have (with alt text and nearby text as a label). Absolute https only.
 */
export function pageImages(page: Pick<ScrapedPage, "url" | "markdown" | "html">): PageImage[] {
  const out: PageImage[] = [];
  const seen = new Set<string>();
  const push = (url: string | null, label: string) => {
    if (!url || seen.has(url) || out.length >= MAX_IMAGES) return;
    seen.add(url);
    out.push({ url, label: label.replace(/\s+/g, " ").trim().slice(0, 100) });
  };
  for (const m of page.markdown.matchAll(MD_IMAGE)) push(resolve(m[2], page.url), m[1]);
  if (page.html) {
    try {
      const $ = cheerio.load(page.html);
      $("img, source").each((_, el) => {
        const $el = $(el);
        const srcset = $el.attr("srcset") ?? $el.attr("data-srcset");
        const src =
          (srcset ? pickFromSrcset(srcset) : undefined) ??
          $el.attr("data-src") ??
          $el.attr("data-lazy-src") ??
          $el.attr("src");
        const alt = $el.attr("alt") ?? $el.closest("picture").find("img").attr("alt") ?? "";
        const near = $el.closest("a, li, figure, article").first().text() || $el.parent().parent().text();
        push(resolve(src, page.url), `${alt && !isHttpsUrl(alt) ? `alt="${alt}" ` : ""}${near ? `near "${near.trim().slice(0, 60)}"` : ""}`);
      });
    } catch {
      // markdown images are enough
    }
  }
  return out;
}

/**
 * True when the image URL (or the relative path it was resolved from) is literally in the scraped
 * page, and is https: no invented URLs reach the line-up.
 */
export function imageInPage(url: string, page: Pick<ScrapedPage, "url" | "markdown" | "html">): boolean {
  if (!isHttpsUrl(url)) return false;
  const text = `${page.markdown}\n${page.html}`;
  if (text.includes(url) || text.includes(url.replace(/&/g, "&amp;"))) return true;
  try {
    const u = new URL(url);
    if (u.origin !== new URL(page.url).origin) return false;
    const rel = `${u.pathname}${u.search}`;
    return rel.length > 1 && (text.includes(rel) || text.includes(rel.replace(/&/g, "&amp;")));
  } catch {
    return false;
  }
}

/** The page as Claude sees it: markdown with each image replaced by [image N], then HTML-only images. */
export function promptPage(page: Pick<ScrapedPage, "url" | "markdown">, images: PageImage[]): string {
  const index = new Map(images.map((img, i) => [img.url, i + 1]));
  const md = page.markdown.replace(MD_IMAGE, (_all, text: string, src: string) => {
    const n = index.get(resolve(src, page.url) ?? "");
    return n ? `[image ${n}${text && !isHttpsUrl(text) ? `: ${text}` : ""}]` : "";
  });
  const inMarkdown = new Set([...page.markdown.matchAll(MD_IMAGE)].map((m) => resolve(m[2], page.url)));
  const extra = images
    .map((img, i) => ({ img, n: i + 1 }))
    .filter(({ img }) => !inMarkdown.has(img.url))
    .map(({ img, n }) => `[image ${n}] ${img.label}`);
  return [md.slice(0, MAX_MARKDOWN_CHARS), extra.length ? `\nImages found only in the HTML:\n${extra.join("\n")}` : ""].join("");
}

// ---------- Claude ----------

const TOOL_NAME = "save_lineup";

const LINEUP_TOOL: Anthropic.Tool = {
  name: TOOL_NAME,
  description: "Save the festival line-up found on the page.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      artists: {
        type: "array",
        description: "Performers announced on the page, in page order.",
        items: {
          type: "object",
          properties: {
            name: { type: "string", description: "The artist's name exactly as the page writes it." },
            image: {
              anyOf: [{ type: "integer" }, { type: "null" }],
              description: "N of the [image N] marker that is this artist's photo, or null.",
            },
          },
          required: ["name", "image"],
          additionalProperties: false,
        },
      },
    },
    required: ["artists"],
    additionalProperties: false,
  },
};

export const lineupOutputSchema = z.object({
  artists: z.array(
    z.object({
      name: z.string(),
      image: z.number().int().nullable().optional(),
    }),
  ),
});
export type LineupOutput = z.infer<typeof lineupOutputSchema>;

function lineupPrompt(page: ScrapedPage, images: PageImage[], festivalName?: string): string {
  return [
    `<page url="${page.url}">`,
    promptPage(page, images),
    "</page>",
    "",
    `This is a page from the website of ${festivalName ? `the music festival "${festivalName}"` : "a music festival"}. List the festival's line-up: the artists (musicians, DJs, bands, live acts) announced to perform.`,
    "Rules:",
    "- Only performers announced on this page. If it shows several editions or years, use the newest one.",
    "- Leave out stages, sponsors, partners, food vendors, other festivals, talk hosts, staff, ticket types and placeholders such as \"TBA\", \"?\" or \"More names to be announced\".",
    "- Write each name exactly as the page does, keeping accents and symbols. A combined act (\"A b2b B\", \"A x B\") is one entry, as on the page. No duplicates.",
    "- Images are shown as [image N]. Set image to N only when that image is clearly this artist's photo (next to the name, or its label names the artist); otherwise null. Never guess.",
    `- Page order, at most ${MAX_ARTISTS}. If the page has no line-up, return an empty list.`,
    `Call the ${TOOL_NAME} tool once with the result.`,
  ].join("\n");
}

/** Claude's answer to artists: photo numbers mapped back to page URLs that pass imageInPage. */
export function toArtists(output: LineupOutput, images: PageImage[], page: ScrapedPage): Artist[] {
  return buildArtists(
    output.artists.map((a) => {
      const img = typeof a.image === "number" ? images[a.image - 1] : undefined;
      const url = img && imageInPage(img.url, page) ? img.url : null;
      return { name: a.name, image_url: url };
    }),
  );
}

async function askClaude(
  client: Pick<Anthropic, "messages">,
  page: ScrapedPage,
  images: PageImage[],
  festivalName?: string,
): Promise<LineupOutput | null> {
  // One tool, strict schema. tool_choice stays "auto": the current models (claude-sonnet-5-5,
  // claude-opus-5-5) reject a forced tool_choice, so the prompt asks for the call instead.
  const res = await client.messages.create({
    model: anthropicModel(),
    max_tokens: 8000,
    output_config: { effort: "low" },
    tools: [LINEUP_TOOL],
    tool_choice: { type: "auto" },
    messages: [{ role: "user", content: lineupPrompt(page, images, festivalName) }],
  });
  const block = res.content.find((b) => b.type === "tool_use" && b.name === TOOL_NAME);
  if (!block || block.type !== "tool_use") return null;
  const parsed = lineupOutputSchema.safeParse(block.input);
  return parsed.success ? parsed.data : null;
}

// ---------- Firecrawl ----------

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** POST /v2/scrape. Null on any failure (missing key, timeout, blocked site). */
export const firecrawlScrape: Scraper = async (url, formats) => {
  try {
    const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${firecrawlApiKey()}` },
      body: JSON.stringify({ url, formats, onlyMainContent: false, timeout: FIRECRAWL_MS - 2000 }),
      signal: AbortSignal.timeout(FIRECRAWL_MS),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: Record<string, unknown> };
    const data = json.data;
    if (!data) return null;
    const meta = (data.metadata ?? {}) as Record<string, unknown>;
    const links = Array.isArray(data.links)
      ? data.links
          .map((l) => (typeof l === "string" ? l : str((l as Record<string, unknown>)?.url)))
          .filter(Boolean)
      : [];
    return {
      url: str(meta.url) || str(meta.sourceURL) || url,
      markdown: str(data.markdown),
      html: str(data.html),
      links,
    };
  } catch {
    return null;
  }
};

export type ExtractOptions = {
  festivalName?: string;
  /** Injected in tests. */
  scrape?: Scraper;
  client?: Pick<Anthropic, "messages">;
};

/**
 * Artists announced on the festival's website. Best effort: returns [] on any failure, missing
 * key, timeout or a site without a line-up. Never throws.
 */
export async function extractArtists(websiteUrl: string, opts: ExtractOptions = {}): Promise<Artist[]> {
  try {
    const scrape = opts.scrape ?? firecrawlScrape;
    const client = opts.client ?? new Anthropic({ apiKey: anthropicApiKey(), timeout: CLAUDE_MS, maxRetries: 0 });
    const home = await scrape(websiteUrl, ["markdown", "links", "html"]);
    if (!home) return [];
    const lineupUrl = pickLineupUrl(home.url, pageLinks(home));
    const page = (lineupUrl ? await scrape(lineupUrl, ["markdown", "html"]) : null) ?? home;
    if (!page.markdown.trim() && !page.html.trim()) return [];
    const images = pageImages(page);
    const output = await askClaude(client, page, images, opts.festivalName);
    return output ? toArtists(output, images, page) : [];
  } catch (err) {
    console.error("artist extraction failed", err);
    return [];
  }
}

/**
 * Runs the extraction for one festival and saves it: new names are merged into the existing
 * line-up (its ids stay). When nothing is found the line-up is left alone, except that a festival
 * never extracted (null) gets [] so "we looked" is recorded.
 */
export async function runArtistExtraction(festivalId: string): Promise<{ artists: Artist[]; found: number }> {
  const { data, error } = await createAdminClient()
    .from("festivals")
    .select("id, name, website_url, artists")
    .eq("id", festivalId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("festival not found");
  const existing = parseArtists(data.artists);
  const found = await extractArtists(data.website_url as string, { festivalName: data.name as string });
  if (!found.length) {
    if (data.artists === null) await saveFestivalArtists(festivalId, []);
    return { artists: existing, found: 0 };
  }
  const merged = mergeArtists(existing, found);
  await saveFestivalArtists(festivalId, merged);
  return { artists: merged, found: found.length };
}
