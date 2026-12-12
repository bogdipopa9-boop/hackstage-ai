import { relative } from "node:path";
import type { BrandKit } from "./types.js";

/**
 * A tiny inspection page for one kit: swatches, fonts, a sample button and
 * the screenshots. Not a mapper and not app UI, just a way to eyeball a kit.
 */
export function renderPreview(kit: BrandKit, dir: string): string {
  const c = kit.colors;
  const rel = (p?: string) => (p ? (p.startsWith("http") ? p : relative(dir, p)) : "");
  const fams = [...new Set([kit.fonts.heading.googleFont, kit.fonts.body.googleFont].filter(Boolean))] as string[];
  const gf = fams.length
    ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fams
        .map((f) => `family=${encodeURIComponent(f)}:wght@400;700;900`)
        .join("&")}&display=swap">`
    : "";
  const ff = (f: BrandKit["fonts"]["heading"]) => `'${f.family}', '${f.googleFont ?? f.family}', sans-serif`;
  const sw = (label: string, hex: string) =>
    `<div class="sw"><div style="background:${hex}"></div><b>${label}</b><code>${hex}</code></div>`;
  const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Brand kit: ${esc(kit.name)}</title>${gf}
<style>
body{margin:0;font:14px/1.5 system-ui,sans-serif;background:#111;color:#eee}
main{max-width:1100px;margin:0 auto;padding:32px}
h2{font:600 12px system-ui;text-transform:uppercase;letter-spacing:.08em;color:#888;margin:32px 0 12px}
.row{display:flex;gap:12px;flex-wrap:wrap}
.sw{width:120px}.sw div{height:64px;border-radius:8px;border:1px solid #333}.sw b{display:block;margin-top:6px}.sw code{color:#999}
.stage{background:${c.background};color:${c.text};padding:40px;border-radius:16px}
.stage h1{font-family:${ff(kit.fonts.heading)};font-weight:${kit.fonts.heading.weight};text-transform:${kit.fonts.heading.transform};letter-spacing:${kit.fonts.heading.letterSpacing};font-size:48px;margin:0 0 8px}
.stage p{font-family:${ff(kit.fonts.body)};font-weight:${kit.fonts.body.weight};color:${c.mutedText};margin:0 0 24px}
.card{background:${c.surface};border-radius:${kit.cardRadius};padding:20px;margin-top:24px;color:${c.text}}
.btn{display:inline-block;font-family:${ff(kit.fonts.body)};font-weight:700;border-radius:${kit.button.radius};padding:${kit.button.paddingY} ${kit.button.paddingX};box-shadow:${kit.button.shadow};
 ${kit.button.style === "filled" ? `background:${c.primary};color:${c.onPrimary};border:${kit.button.borderWidth} solid ${c.primary}` : `background:transparent;color:${c.primary};border:${kit.button.style === "outline" ? kit.button.borderWidth : "0px"} solid ${c.primary}`}}
.shots{display:flex;gap:16px;align-items:flex-start}.shots img{border:1px solid #333;border-radius:8px;max-width:100%}
pre{background:#000;padding:16px;border-radius:8px;overflow:auto;font-size:12px}
.meta span{display:inline-block;background:#222;border-radius:99px;padding:2px 10px;margin:0 6px 6px 0}
</style></head><body><main>
<div class="meta"><span>${esc(kit.source.url ?? "uploads")}</span><span>extractor: ${kit.source.extractor}</span><span>normalizer: ${kit.source.normalizer}${kit.source.model ? ` (${kit.source.model})` : ""}</span><span>confidence: colors ${kit.confidence.colors} · fonts ${kit.confidence.fonts} · button ${kit.confidence.button}</span></div>
<h2>Colors</h2><div class="row">${sw("background", c.background)}${sw("surface", c.surface)}${sw("text", c.text)}${sw("muted", c.mutedText)}${sw("primary", c.primary)}${sw("on primary", c.onPrimary)}${sw("accent", c.accent)}</div>
<h2>Palette</h2><div class="row">${c.palette.map((h, i) => sw(String(i + 1), h)).join("")}</div>
<h2>Type, button, card</h2>
<div class="stage">
 ${kit.assets.logoUrl ? `<img src="${esc(rel(kit.assets.logoUrl))}" style="max-height:48px;margin-bottom:16px" alt="logo">` : kit.assets.logoSvg ? `<div style="max-height:48px;max-width:200px;margin-bottom:16px">${kit.assets.logoSvg}</div>` : ""}
 <h1>${esc(kit.name)}</h1><p>${esc(kit.tagline || "Your clips, our aftermovie.")}</p>
 <span class="btn">Add your clips</span>
 <div class="card">Card on surface · radius ${kit.cardRadius}</div>
</div>
<p style="color:#888">Heading: ${esc(kit.fonts.heading.family)} ${kit.fonts.heading.weight} (Google: ${esc(kit.fonts.heading.googleFont ?? "-")}) · Body: ${esc(kit.fonts.body.family)} ${kit.fonts.body.weight} (Google: ${esc(kit.fonts.body.googleFont ?? "-")}) · Button radius ${kit.button.radius}, ${kit.button.style}</p>
<h2>Vibe</h2><div class="meta">${kit.vibe.map((v) => `<span>${esc(v)}</span>`).join("") || "<span>(Claude step not run)</span>"}</div>
${kit.notes ? `<h2>Notes</h2><p>${esc(kit.notes)}</p>` : ""}
<h2>Source screenshots</h2><div class="shots">
 ${kit.assets.screenshotDesktop ? `<img src="${esc(rel(kit.assets.screenshotDesktop))}" style="width:70%">` : ""}
 ${kit.assets.screenshotMobile ? `<img src="${esc(rel(kit.assets.screenshotMobile))}" style="width:25%">` : ""}
</div>
<h2>Hero images</h2><div class="row">${kit.assets.heroImages.map((h) => `<img src="${esc(rel(h))}" style="height:120px;border-radius:8px">`).join("")}</div>
<h2>kit.json</h2><pre>${esc(JSON.stringify({ ...kit, assets: { ...kit.assets, logoSvg: kit.assets.logoSvg ? "(svg)" : undefined } }, null, 2))}</pre>
</main></body></html>`;
}
