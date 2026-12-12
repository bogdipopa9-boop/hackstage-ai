#!/usr/bin/env tsx
/**
 * Usage:
 *   npm run kit -- https://untold.com [more urls...]
 *   npm run kit -- https://site.ro --logo logo.png --banner cover.jpg   # uploads used only if the site fails
 *   npm run kit -- --name "My Fest" --logo logo.png --banner cover.jpg  # uploads only
 * Flags: --refresh (ignore cache)  --no-ai (rules only)  --name "Display name"
 */
import { buildKit } from "./pipeline.js";

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const value = (n: string) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const valued = new Set(["--logo", "--banner", "--name"]);
const urls = args.filter((a, i) => !a.startsWith("--") && !valued.has(args[i - 1] ?? ""));

const uploads = { logo: value("logo"), banner: value("banner") };
const targets: (string | undefined)[] = urls.length ? urls : uploads.logo || uploads.banner ? [undefined] : [];
if (!targets.length) {
  console.error("Give one or more festival URLs, or --logo/--banner files. See src/cli.ts for usage.");
  process.exit(1);
}

let failed = 0;
for (const url of targets) {
  const label = url ?? value("name") ?? "uploads";
  const t0 = Date.now();
  try {
    const { kit, dir, cached } = await buildKit(url, {
      refresh: flag("refresh"),
      noAi: flag("no-ai"),
      uploads,
      name: value("name"),
      log: (m) => console.log(`  [${label}] ${m}`),
    });
    const c = kit.colors;
    console.log(
      `✓ ${label}${cached ? " (cached)" : ""} in ${((Date.now() - t0) / 1000).toFixed(1)}s via ${kit.source.extractor}+${kit.source.normalizer}\n` +
        `  primary ${c.primary} on ${c.onPrimary} · bg ${c.background} · text ${c.text} · accent ${c.accent}\n` +
        `  fonts: ${kit.fonts.heading.family} / ${kit.fonts.body.family} · button radius ${kit.button.radius} (${kit.button.style})\n` +
        `  → ${dir}/kit.json  ·  ${dir}/preview.html`,
    );
  } catch (err) {
    failed++;
    console.log(`✗ ${label}: ${(err as Error).message}`);
  }
}
process.exit(failed ? 1 : 0);
