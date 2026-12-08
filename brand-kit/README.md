# Festival brand kit (test engine)

Turns a festival website URL into one normalized **brand kit** JSON: colors, fonts, button shape, logo, hero images and screenshots. If the site can't be read, it builds the kit from an uploaded logo and banner instead.

This is a self-contained test module, meant for a few demo runs. It is not production code and it has **no UI mapping**. How the app uses the kit (full reskin, subtle tints, an in-app camera screen...) is a separate "mapper" that reads `kit.json`. Nothing here needs to change when that decision is made.

## How it works

```
url ─► 1. Extractor ──────────────► raw.json + screenshots
         a. Playwright (headless Chromium): real computed styles
         b. Firecrawl, only if (a) failed and FIRECRAWL_API_KEY is set
         c. Uploaded logo/banner, if both failed (or no url)
    ─► 2. Heuristic normalizer ──► kit.heuristic.json  (rules only, offline, deterministic)
    ─► 3. Claude vision ─────────► kit.json             (screenshots + raw + draft → corrected kit)
         skipped automatically without credentials; kit.json is then the heuristic kit
    ─► preview.html (tiny page to eyeball the kit)
```

Every run is cached in `cache/<site>/`. Runs reuse the cache unless you pass `--refresh`, so demo kits can be baked once and committed.

What the extractor reads from the page:
- **Colors:** every visible element's background (weighted by painted area, above-the-fold counts triple), text colors (weighted by text length), border colors, `:root` CSS color variables, `theme-color`.
- **Fonts:** computed `font-family`, weight, transform and letter spacing for h1/h2/h3/nav/p/body, font usage by text length, `@font-face` rules, loaded `document.fonts`, and the font files the page downloaded.
- **Buttons:** up to 8 CTA candidates with background, text color, radius, padding, border, shadow and font, scored by fill, saturation, position and wording ("tickets", "buy"...).
- **Assets:** logo (img or inline svg in the header), favicon, og:image, the largest hero images, desktop (1440×900) and mobile (390×844) screenshots.
- It tries to click an obvious cookie "Accept" button first so the banner doesn't skew colors.

## Run it

```bash
cd brand-kit
npm install                       # uses the Playwright browser already on the machine; otherwise: npx playwright install chromium
ant auth login                    # or export ANTHROPIC_API_KEY=...  (optional: without it you get the rules-only kit)

npm run demo                      # Untold, Electric Castle, Beach Please
npm run kit -- https://some-fest.ro
npm run kit -- https://some-fest.ro --logo logo.png --banner cover.jpg   # uploads used only if the site fails
npm run kit -- --name "My Fest" --logo logo.png --banner cover.jpg       # uploads only
# flags: --refresh  --no-ai  --name "Display name"

npm run test:fixtures             # offline self-test on 3 synthetic pages, no key needed
```

Env: `ANTHROPIC_MODEL` (default `claude-opus-5-5`), `FIRECRAWL_API_KEY` (optional backup), `BRAND_KIT_CACHE` (cache folder).

The Claude call uses structured output (the zod schema in `src/types.ts`) and has server-side refusal fallbacks turned on (`fallbacks: "default"`), so a policy decline is retried on another model instead of failing.

## Use it from another project

```ts
import { buildKit } from "./brand-kit/src/pipeline.js";
const { kit } = await buildKit("https://untold.com");          // cached after the first run
kit.colors.primary; kit.fonts.heading.googleFont; kit.button.radius; kit.assets.heroImages;
```

Or just read `cache/<site>/kit.json`. The shape is `BrandKit` in `src/types.ts`.

## Files

| File | What |
| --- | --- |
| `src/types.ts` | `RawSignals` (what was seen) and `BrandKit` (normalized output, zod schema) |
| `src/extract/playwright.ts` | Primary extractor |
| `src/extract/firecrawl.ts` | Backup extractor |
| `src/extract/uploads.ts` | Fallback: dominant colors from uploaded images |
| `src/normalize/heuristic.ts` | Rules-only kit |
| `src/normalize/claude.ts` | Claude vision normalizer |
| `src/pipeline.ts` | Orchestration + cache |
| `src/preview.ts` | Inspection page |
| `test/` | Offline fixture test |

## Known limits

- Gradients and background images aren't colors in CSS, so the rules-only kit misses them. Claude reads them from the screenshot.
- Bot walls (Cloudflare etc.) can block headless Chromium from datacenter IPs. Running from a home connection usually works; otherwise Firecrawl or the uploads take over.
- Custom brand fonts: the kit keeps the real family name and file URLs, plus the closest Google Font in `googleFont`. Licensing of the original files is up to you.
