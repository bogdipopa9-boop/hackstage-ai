# 06 · Theme generation

> **Since 12 Dec 2026 the festival brings only its logo and ONE brand colour.** Everything else on a festival page (black background, fonts, corners, layout) is CrowdCut's fixed UI v2 design. The section right below is the current behaviour; the sections after it ("How it works" to "Applying the theme") describe the earlier full-reskin theme and are kept for history only. Line-up extraction and Timing still apply.

## Logo + brand colour (current, 12 Dec 2026)

```
website_url ──► 1. Read the page: Firecrawl (branding + screenshot + rawHtml), else a plain GET of the HTML
            ──► 2. Logo: Firecrawl branding logo, else an <img> marked "logo" (header first, never sponsor/footer
                   logos), else the largest apple-touch-icon, else a large or SVG favicon. og:image is never used.
            ──► 3. Colour, cheapest and most explicit signal first (lib/theme/brand-color.ts):
                   <meta name="theme-color"> → brand-named CSS custom properties (--brand, --primary, --accent…)
                   → Firecrawl branding colours → the most used saturated colour in the page's CSS
                   (inline + up to 4 linked stylesheets). Near-black, near-white, grey and framework
                   defaults (Bootstrap/WordPress blues) never count.
            ──► 4. Only when 3 finds nothing: Claude picks one hex from the screenshot / logo / cover
                   (lib/theme/generate.ts generateAccent, never throws, no SVG images).
            ──► 5. Save theme v3, theme_status = ready (raw signals in festivals.theme_source).
```

- **Theme v3** (`lib/theme/schema.ts`): `{ version: 3, colors: { primary }, logoUrl?, colorSource? }`. `colorSource` is one of `theme-color`, `css-var`, `branding`, `css`, `llm`, `default`, `manual` and is shown on the dashboard ("From beach-please.ro", "Your colour"…). Old version 2 rows still parse: only `colors.primary` and `logoUrl` are read.
- **Logo priority on every screen:** the organizer's uploaded logo (`festivals.logo_path`) always wins over the scraped `theme.logoUrl`; with neither, the festival name is shown in CrowdCut's font.
- **Colour on screen** (`lib/theme/v2.ts festivalVars`): the stored colour is the raw brand colour. The page draws it lightened (same hue) when it is below 4.5:1 on black, with black or white text on it. Only `--c-primary`, `--c-on-primary` and `--c-accent` are set per festival.
- **Failure:** a site that cannot be read and gives no colour ends `theme_status = failed` (the previous theme is kept). The setup screen then lets the organizer pick a colour and upload a logo by hand and publish. A site that is read but has no brand-like colour ends `ready` with CrowdCut's default accent (white, `colorSource: "default"`).
- **Organizer controls:** the create form previews the logo and colour while the website is typed (`POST /api/org/brand-preview`, read-only, works in demo mode); the dashboard Theme tab has the logo upload, one colour picker (saved with `colorSource: "manual"`), "Re-fetch from website" and "Save and publish".
- **Fetching safety:** organizers type the URL, so server-side fetches accept only public http(s) hosts, follow redirects by hand (each hop re-checked) and refuse hosts that resolve to private, loopback or link-local addresses.

## How it works (overview, before 12 Dec 2026)

```
website_url ──► 1. Render in a real headless browser (Firecrawl)
                   → branding JSON (colors, fonts, button styles, logo) + screenshot + HTML
            ──► 2. Claude (vision) reads screenshot + branding → Theme JSON
            ──► 3. Validate, fix contrast, resolve fonts → save
fallback:   site blocked or empty → Claude builds the Theme from the uploaded cover + logo
```

## Provider choice

**Primary: [Firecrawl](https://docs.firecrawl.dev/features/scrape) `/scrape` with `formats: ["branding", "screenshot", "rawHtml"]`.**

Why this one:

- One HTTPS call from a normal Vercel route handler. No browser to host, so no Chromium-on-Vercel problems.
- It renders the page in a real browser behind managed proxies, so festival sites see a normal visitor.
- Its `branding` format already returns what we need: `colors` (primary, secondary, accent, background, textPrimary, textSecondary, link), `fonts` (family + role), `typography`, `spacing` (incl. base unit and border radius), `components` (`buttonPrimary`, `buttonSecondary`, `input` with background, textColor, borderRadius, borderColor), `logo`, `images` (logo, favicon, og image), `colorScheme`, `personality`.
- Formats can be combined in one request, so the screenshot comes back in the same call (as a URL valid 24 h).
- Free plan: 1,000 credits a month, 1 credit per page, no card ([pricing](https://www.firecrawl.dev/pricing)). Enough for the whole event.

What it doesn't give: button padding and shadows. Claude reads those from the screenshot.

**Alternatives considered (do not build unless Firecrawl fails in testing):**

| Option | Why not primary |
| --- | --- |
| Self-hosted Playwright on Vercel (`playwright-core` + `@sparticuz/chromium`) | Works but fragile: large bundle, cold starts, memory limits, and Vercel's datacenter IPs get bot-blocked more often. More code to write. |
| Playwright on a separate server (Railway/Fly) | Full control of computed styles, but one more service to deploy and keep alive during the demo. |
| [Browserless](https://www.browserless.io/feature/playwright-cloud) (hosted Chrome, `chromium.connectOverCDP`) | Good plan B: free plan 1,000 units/month, 2 concurrent browsers. We'd have to write our own style extraction script (below). |
| Cloudflare Browser Run | Needs a Cloudflare Worker, outside our stack. |

**Plan B, only if needed:** implement `lib/theme/extract-browserless.ts` behind the same `extractSite(url)` interface, selected with env `THEME_EXTRACTOR=browserless`. It connects with `chromium.connectOverCDP(wss://…?token=BROWSERLESS_TOKEN)`, loads the page at 390×844 and 1440×900, waits for network idle, takes screenshots, and runs `page.evaluate` that reads `getComputedStyle` of: `body`, `h1`, `h2`, the first 5 visible `button`/`a[class*=btn]`/`[role=button]` elements (background, color, border-radius, padding, box-shadow, border, font-family, font-weight, text-transform, letter-spacing), plus all `@font-face` rules from `document.styleSheets`. It returns the same `SiteSignals` shape as Firecrawl.

## `SiteSignals` (output of step 1)

`lib/theme/extract.ts` exports `extractSite(url): Promise<SiteSignals>`, and saves the result to `festivals.theme_source`.

```ts
type SiteSignals = {
  url: string;
  ok: boolean;                 // false = blocked, timeout or empty page
  screenshotUrl?: string;      // desktop, above the fold
  branding?: unknown;          // Firecrawl branding object, stored as-is
  fontsFromCss: { family: string; srcUrl?: string }[];  // @font-face / Google Fonts links parsed from rawHtml
  title?: string;
  description?: string;
  ogImage?: string;
  logoUrl?: string;
};
```

Request: `POST https://api.firecrawl.dev/v2/scrape` with `Authorization: Bearer FIRECRAWL_API_KEY`, body `{ url, formats: ["branding", "screenshot", "rawHtml"], onlyMainContent: false, timeout: 30000 }` (or the `firecrawl` npm SDK). Treat `ok = false` when the call errors, times out, or the branding has no colors.

## Theme object

Stored in `festivals.theme` (jsonb). One zod schema in `lib/theme/schema.ts` validates the AI output, the manual editor and the API.

```ts
type Theme = {
  version: 2;
  colors: {
    background: string;   // hex, page background
    surface: string;      // cards, sheets
    primary: string;      // main buttons, shutter ring
    onPrimary: string;    // text on primary
    accent: string;       // highlights, progress bars
    text: string;         // body text on background
    mutedText: string;
  };
  fonts: {
    heading: { family: string; weight: number; transform: 'none' | 'uppercase'; letterSpacing: string };
    body:    { family: string; weight: number };
  };
  button: {
    radius: string;       // CSS length, e.g. "0px", "12px", "999px"
    paddingX: string;     // e.g. "24px"
    paddingY: string;     // e.g. "14px"
    borderWidth: string;  // e.g. "0px" or "2px"
    shadow: string;       // CSS box-shadow or "none"
    style: 'filled' | 'outline' | 'ghost';
  };
  cardRadius: string;
  cornerStyle: 'round' | 'squircle' | 'chamfer'; // chamfer = cut top-left and bottom-right corners (clip-path), e.g. a cyberpunk look
  surface: 'solid' | 'glass';  // glass = iOS-style liquid glass panels (backdrop blur + saturate, specular top edge)
  backgroundStyle: 'solid' | 'gradient' | 'grain' | 'image';
  gradient?: { from: string; to: string; angle: number };
  logoUrl?: string;       // from the site, or the uploaded logo
  heroImageUrl?: string;  // og image, site hero, or the uploaded cover
  vibe: string[];         // 3-5 words, e.g. ["beach", "sunset", "summer party"]
  copy: {
    tagline: string;      // max 60 chars
    ctaLabel: string;     // label of the "Add your clips" button, max 24 chars
  };
  source: 'website' | 'uploads';  // which path produced it
};
```

## Step 2: Claude turns signals into a Theme

`lib/theme/generate.ts`, model from `ANTHROPIC_MODEL`.

- **Input when `ok`:** the screenshot (image input, by URL or downloaded and sent as base64), the Firecrawl branding JSON, `fontsFromCss`, title and description, the uploaded cover and logo if present, and the optional `hint` from the regenerate request.
- **Input when not `ok` (fallback):** the uploaded cover photo and logo as images, plus the festival name. If neither was uploaded, use the default theme and set `theme_status = failed`.
- Force structured output with one tool whose input schema is the Theme JSON schema.
- Prompt intent: "Recreate this festival's visual identity as a mobile app theme. Use the exact brand colors, fonts and button shape from the signals when present; read padding, shadows and overall feel from the screenshot. With only a banner and logo, derive the palette from them and choose fonts that match their style."
- Validate with zod; on failure retry once with the errors appended.

## Step 3: Fonts, contrast, save

- **Fonts.** If the family is on Google Fonts (check: `GET https://fonts.googleapis.com/css2?family=<Family>:wght@<w>` returns 200), load it from Google. If it is a custom font from the festival's site, do not hotlink or copy the font file (licensing and CORS); ask Claude for the closest Google Font (it is part of the same tool call: return `fonts.*.family` as a Google Font and keep the original name in `theme_source`). If the check fails anyway, fall back to the closest family from this list: Inter, Poppins, Montserrat, Bebas Neue, Anton, Oswald, Space Grotesk, Syne, Archivo Black, Righteous, Pacifico, Permanent Marker, Unbounded, Rubik, DM Sans, Playfair Display, Orbitron, Monoton.
- **Contrast** (`lib/theme/contrast.ts`): if `text`/`background` or `onPrimary`/`primary` contrast is below 4.5:1, adjust the foreground's lightness until it passes.
- **Save** the theme, set `theme_status = ready`. On error set `failed` and keep the previous theme, if any.

## Applying the theme (`lib/theme/apply.ts`)

`app/f/[slug]/layout.tsx` loads the festival, injects a Google Fonts `<link>` for the two families, and renders a wrapper with CSS variables:

```
--c-bg --c-surface --c-primary --c-on-primary --c-accent --c-text --c-muted
--font-heading --font-heading-weight --font-heading-transform --font-heading-tracking
--font-body --font-body-weight
--btn-radius --btn-px --btn-py --btn-border --btn-shadow --card-radius
--corner-style --surface
```

Tailwind config maps these to utilities (`bg-fest-bg`, `text-fest-primary`, `font-fest-heading`, `rounded-fest-btn`, `shadow-fest-btn`, ...). A shared `<FestButton>` component renders `button.style` (filled, outline, ghost) from the variables. Themed components use only these utilities. Switching from the black landing list to a festival is a re-render with new variables; animate it with a 300 ms fade.

If `theme` is null, use the neutral app style from file 05 (black, white, Space Grotesk) as the default theme so the page still renders. The cross-fade from the landing list starts from these same values.

## Line-up extraction (added on 12 Dec 2026 by Razvan's request)

`lib/theme/artists.ts`, best effort: it never throws and returns `[]` on any failure.

1. **Firecrawl** reads the homepage (`markdown`, `links`, `html`). The line-up page is the best same-site link scored on its path and text: "line-up" > "artists" (also `artisti`) > "program", deeper paths, one-artist pages (id-like last segment) and query strings score lower. Firecrawl then reads that page; if there is none or it fails, the homepage is used.
2. **Claude** (`ANTHROPIC_MODEL`, effort `low`) gets the page markdown with every image replaced by a numbered `[image N]` marker (images only in the HTML are listed after it) and calls one strict tool, `save_lineup`: `{ artists: [{ name, image: N | null }] }`. Claude never writes a URL: `N` is mapped back to the page's own image, and a photo is kept only if it is https and appears in the scraped page. Names keep the page's spelling; stages, sponsors and "TBA" are left out; with several editions, the newest. `tool_choice` stays `auto` because the current models reject a forced tool choice, so the prompt asks for the call.
3. zod validates; names are trimmed, deduplicated case-insensitively, capped at 200 and given slug ids (file 03).

Timeouts: Firecrawl 15 s per call, Claude 25 s, no retries, so two scrapes and the model fit in a 60 s function. It runs on festival create next to the theme (`Promise.allSettled` in `after()`), and from the Listing tab's "Find artists on the website" (file 04). New names are merged into the saved line-up; a festival never read before gets `[]` when nothing is found, so "we looked" is recorded.

## Timing

Generation takes a few seconds to tens of seconds. The festival home renders with the default theme while `theme_status = generating` and polls `GET /api/festivals/:slug` every 3 s until it is `ready`. Run generation in the route handler with `export const maxDuration = 60`, and kick it off with Next.js `after()` so `POST /api/festivals` returns immediately.

- OPEN: which festivals and websites are used in the demo. Real festival names and logos may need the organizers' permission.
