import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { join, resolve } from "node:path";
import { extractWithPlaywright } from "./extract/playwright.js";
import { extractWithFirecrawl } from "./extract/firecrawl.js";
import { extractFromUploads } from "./extract/uploads.js";
import { heuristicKit } from "./normalize/heuristic.js";
import { claudeKit, DEFAULT_MODEL } from "./normalize/claude.js";
import { renderPreview } from "./preview.js";
import type { BrandKit, BrandKitCore, RawSignals } from "./types.js";

export const CACHE_DIR = resolve(process.env.BRAND_KIT_CACHE ?? new URL("../cache", import.meta.url).pathname);

export type BuildOptions = {
  /** Ignore the cached kit and extract again. */
  refresh?: boolean;
  /** Skip Claude even if a key is set (rules-only kit). */
  noAi?: boolean;
  /** Fallback images if the site can't be read (or the only source if no url). */
  uploads?: { logo?: string; banner?: string };
  name?: string;
  log?: (msg: string) => void;
};

export type BuildResult = { kit: BrandKit; raw: RawSignals; dir: string; cached: boolean };

/**
 * url -> RawSignals -> BrandKit, with every step written to cache/<slug>/.
 *   1. Playwright (real computed styles + screenshots)
 *   2. Firecrawl, if Playwright failed and FIRECRAWL_API_KEY is set
 *   3. Uploaded logo/banner, if both failed (or no url was given)
 * Then the heuristic draft, then Claude (if ANTHROPIC_API_KEY or an `ant` login is available).
 */
export async function buildKit(url: string | undefined, opts: BuildOptions = {}): Promise<BuildResult> {
  const log = opts.log ?? (() => {});
  const slug = slugify(url ?? opts.name ?? "uploads");
  const dir = join(CACHE_DIR, slug);
  await mkdir(dir, { recursive: true });

  if (!opts.refresh && (await exists(join(dir, "kit.json")))) {
    log(`cache hit: ${dir}`);
    return {
      kit: JSON.parse(await readFile(join(dir, "kit.json"), "utf8")),
      raw: JSON.parse(await readFile(join(dir, "raw.json"), "utf8")),
      dir,
      cached: true,
    };
  }

  const attempts: string[] = [];
  let raw: RawSignals | undefined;
  if (url) {
    log(`playwright: loading ${url}`);
    raw = await extractWithPlaywright(url, dir);
    if (!raw.ok) {
      attempts.push(`playwright: ${raw.error}`);
      if (process.env.FIRECRAWL_API_KEY) {
        log(`playwright failed (${raw.error}); trying firecrawl`);
        raw = await extractWithFirecrawl(url, dir);
        if (!raw.ok) attempts.push(`firecrawl: ${raw.error}`);
      }
    }
  }
  if ((!raw || !raw.ok) && (opts.uploads?.logo || opts.uploads?.banner)) {
    log("using uploaded logo/banner");
    raw = await extractFromUploads(opts.name ?? slug, opts.uploads, dir);
    if (!raw.ok) attempts.push(`uploads: ${raw.error}`);
  }
  if (!raw || !raw.ok) {
    if (raw) await writeFile(join(dir, "raw.json"), JSON.stringify(raw, null, 2));
    throw new Error(`Could not build a kit for ${url ?? slug}.\n  ${attempts.join("\n  ") || "no source given"}`);
  }
  await writeFile(join(dir, "raw.json"), JSON.stringify(raw, null, 2));

  const draft = heuristicKit(raw, opts.name);
  await writeFile(join(dir, "kit.heuristic.json"), JSON.stringify(draft, null, 2));

  let core: BrandKitCore = draft;
  let normalizer: BrandKit["source"]["normalizer"] = "heuristic";
  if (!opts.noAi) {
    try {
      log(`claude: normalizing with ${DEFAULT_MODEL}`);
      core = await claudeKit(raw, draft);
      if (opts.name) core.name = opts.name;
      normalizer = "claude";
    } catch (err) {
      const msg = String((err as Error)?.message ?? err);
      log(`claude skipped: ${msg.split("\n")[0]}`);
      core = { ...draft, notes: `${draft.notes} Claude step skipped: ${msg.split("\n")[0]}`.trim() };
    }
  }

  const kit: BrandKit = {
    version: 1,
    ...core,
    source: {
      url,
      extractor: raw.method,
      normalizer,
      model: normalizer === "claude" ? DEFAULT_MODEL : undefined,
      createdAt: new Date().toISOString(),
    },
    assets: {
      logoUrl: raw.logo?.src,
      logoSvg: raw.logo?.svg,
      faviconUrl: raw.favicon,
      ogImageUrl: raw.ogImage,
      heroImages: raw.heroImages,
      fontFiles: raw.fontFiles,
      screenshotDesktop: raw.screenshots.desktop,
      screenshotMobile: raw.screenshots.mobile,
    },
  };
  await writeFile(join(dir, "kit.json"), JSON.stringify(kit, null, 2));
  await writeFile(join(dir, "preview.html"), renderPreview(kit, dir));
  return { kit, raw, dir, cached: false };
}

export function slugify(s: string): string {
  return s
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 60);
}

async function exists(p: string) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}
