/**
 * Offline check of the whole pipeline against three synthetic pages in
 * test/fixtures (they mimic style values seen on real festival sites, but are
 * not copies of them). Rules-only (no Claude) so it runs without a key.
 *   npm run test:fixtures
 */
import { createServer } from "node:http";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import type { AddressInfo } from "node:net";

const fixturesDir = new URL("./fixtures/", import.meta.url).pathname;
process.env.BRAND_KIT_CACHE = new URL("../cache/_fixtures", import.meta.url).pathname;
const { buildKit } = await import("../src/pipeline.js");

const server = createServer(async (req, res) => {
  try {
    const body = await readFile(join(fixturesDir, (req.url ?? "/").replace(/^\//, "") || "index.html"));
    res.writeHead(200, { "content-type": "text/html" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const cases = [
  { file: "untold-like.html", primary: "#F1FF55", font: "Poppins", radius: "999px" },
  { file: "ec-like.html", primary: "#F1FF00", font: "Space Grotesk", radius: "0px" },
  { file: "beach-like.html", primary: "#00FF00", font: "Geist", radius: "12px" },
];

await rm(process.env.BRAND_KIT_CACHE, { recursive: true, force: true });
let failures = 0;
for (const c of cases) {
  const { kit, dir } = await buildKit(`${base}/${c.file}`, { refresh: true, noAi: true });
  const checks: [string, unknown, unknown][] = [
    ["primary", kit.colors.primary, c.primary],
    ["heading font", kit.fonts.heading.family, c.font],
    ["button radius", kit.button.radius, c.radius],
    ["dark scheme", kit.colorScheme, "dark"],
  ];
  const bad = checks.filter(([, got, want]) => got !== want);
  failures += bad.length;
  console.log(
    `${bad.length ? "✗" : "✓"} ${c.file}: ` +
      checks.map(([n, got, want]) => (got === want ? `${n} ${got}` : `${n} ${got} (want ${want})`)).join(", "),
  );
  console.log(`   bg ${kit.colors.background} text ${kit.colors.text} onPrimary ${kit.colors.onPrimary} accent ${kit.colors.accent} logo ${kit.assets.logoUrl ? "img" : kit.assets.logoSvg ? "svg" : "none"} → ${dir}`);
}

// Fallback path: build a kit from "uploaded" images (reuse a fixture screenshot as the banner).
const { dir: beachDir } = await buildKit(`${base}/beach-like.html`, { noAi: true });
const up = await buildKit(undefined, {
  refresh: true,
  noAi: true,
  name: "Uploads Fest",
  uploads: { banner: join(beachDir, "screenshot-desktop.png") },
});
const upOk = up.kit.source.extractor === "uploads" && up.kit.colors.palette.length > 0;
failures += upOk ? 0 : 1;
console.log(`${upOk ? "✓" : "✗"} uploads fallback: bg ${up.kit.colors.background} primary ${up.kit.colors.primary} palette ${up.kit.colors.palette.join(" ")}`);

// Blocked site + uploads: Playwright fails, kit comes from the uploads.
const blocked = await buildKit("http://127.0.0.1:1/unreachable", {
  refresh: true,
  noAi: true,
  name: "Blocked Fest",
  uploads: { banner: join(beachDir, "screenshot-desktop.png") },
});
const blockedOk = blocked.kit.source.extractor === "uploads";
failures += blockedOk ? 0 : 1;
console.log(`${blockedOk ? "✓" : "✗"} unreachable site falls back to uploads (extractor=${blocked.kit.source.extractor})`);

server.close();
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
