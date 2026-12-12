# 05 · Screens

Mobile-first (design at 390 px wide), must also work on desktop for festival screens.

## Attendee

| Route | Screen | Details |
| --- | --- | --- |
| `/welcome` | **Fan onboarding** (neutral) | First open only (`onboarded` false). Step 1: what the app does in one line + "Get started". Step 2: name (shown in credits) + photo: "Take a selfie", "Choose from library" or "Skip for now". Name is required before the first send, so skipping here just moves the ask to Submit. Then → `/`. Anonymous Supabase auth so there is no sign-up form. **Since 12 Dec:** sign-in is email + password on the sign-in screen at `/` (Create account asks name, email, password; the name is saved and onboarding is done), anonymous sign-in is removed, `/welcome` only redirects to `/`, fan pages send a signed-out visitor to `/?next=<page>`, and an account that never chose is asked once "How are you using CrowdCut?" (attendee → `/`, festival → `/org`). |
| `/me` | **Profile** (neutral) | Reached from the avatar top-right on `/`. Photo + name (editable), optional notification email, "Your videos" (videos they are credited in), "Clips you sent" per festival, "Remove my clips" and "Delete account". |
| `/` | **Landing list** | Black page, app name on top, the user's city on the right, then a fixed search bar (look below). A vertical list of festival **blocks** (look below). The festival closest to the user is first and expanded (tall banner, "Closest to you · 2.4 km" pill, round white arrow button); the rest are compact blocks under an "All festivals" label. No festival styling here at all. Tap a block → `/f/:slug`. |
| `/f/:slug` | **Festival home** (themed) | Full reskin from the festival theme (file 06), colors **and shapes** (corner style, glass or solid panels, display font). Cover image as full-bleed hero fading into the theme background. Under it, only what the UX needs: the festival name as title, three detail rows (dates, gate hours, location) and **one** themed **"Upload your clips"** button that opens the native picker (file 07). No menu, no second button. A round back button top-left returns to `/`. The button copies the shape, color and type of the festival site's own main CTA (e.g. its "Get tickets" button). |
| `/f/:slug/capture` | **Capture** (themed, STRETCH, see file 07) | Full-screen camera (file 07) with video/photo toggle, shutter, flip camera, and an **"Add videos"** button that opens the gallery picker. Tray of captured/added items with remove (×). "Next" → `/submit`. |
| `/f/:slug/artist` | **Who did you film?** (themed; added on 12 Dec 2026 by Razvan's request) | After "Next" on the clips screen when the festival has artists. Round back button and the title on top. A horizontal carousel that snaps to the centre: the centred artist card (about 250×340, photo with a dark gradient and the name in the heading font; without a photo a dark card with a big name and an accent detail) is sharp, the neighbours are smaller, blurred and dimmed and sharpen as they slide in; tapping one centres it. Search field above it when there are 9 or more artists. Bottom: **"That's who I filmed"** (saves the pick for the selected clips) and **"Not sure"** (clears it), both → `/submit`. Skipped (straight to `/submit`) when the festival has no artists; back to `/f/:slug` when no clips are selected. Keyboard and screen readers: listbox with arrow keys, the centred name is announced. |
| `/f/:slug/submit` | **Submit** (themed) | Thumbnails of selected items. If the profile has no name or avatar: name field + avatar picker (camera or gallery). Consent checkbox (file 07) must be ticked. "Send" uploads with a progress bar per file. |
| `/f/:slug/done` | **Sent** (themed) | After upload. Shows upload progress first (big % + one progress bar per file, "keep the app open"), then "You're in." with a preview of the end-credits card (the attendee's avatar + name highlighted among others). Buttons: "Done" and "Add more clips". Under them an optional "Ping me when it drops" email field (saved to `notify_email`). If some files failed: "N clip didn't send" list with "Retry" and "Skip". |
| `/v/:videoId` | **Your video is out** (themed by the video's festival) | Player paused on the end credits with the attendee's avatar + name highlighted, scrubber, "Save video" and "Share". Reached from a notification. Notification: email to `notify_email` when a video they are credited in is ready (web push needs the site installed to the home screen on iOS, so email is the default). |

**Attendee edge states** (all themed): camera permission denied (explain + "Open Settings" + "Choose from library instead"); over the limit (file too long or too big, per file 07, with "Trim" or "Remove"); festival ended (upload closed, link to the videos that are out).

Selected media between capture and submit live in client state (React context or zustand), not in the database.

Added on 12 Dec 2026 by Razvan's request: the artist pick lives in the same client state (one choice per session, stored on every selected clip; clips added later inherit it). Submit shows it as an accent **"Filmed: NAME"** chip that opens the picker again, and its back button goes to the picker when the festival has artists.

## Festival

| Route | Screen | Details |
| --- | --- | --- |
| `/org/login` | **Login** | Email magic link. Neutral app styling. Two states: email form ("Send me a sign-in link"), then "Check your email". The same link creates the account. **Since 12 Dec:** email + password instead (Sign in / Create festival account), no email confirmation; the magic link is parked (`/auth/callback` stays, nothing links to it). |
| `/org/welcome` | **Removed 12 Dec** | Organizer onboarding is gone: organizers give their name when they create the account on `/org/login` and land on `/org` (which offers "List your festival"). The route only redirects to `/org`. |
| `/org` | **My festivals** | List of own festivals with published state; "New festival" button. |
| `/org/festivals/new` | **Create listing** | Name, website link, cover photo upload, logo upload (optional, stored as `logo_path` in bucket `covers`, used if the site can't be read; falls back to `theme.logoUrl`), city, start and end date, location (lat/lng; GUESS: a city picker that fills coordinates is enough). "Create" → `POST /api/festivals` → redirect to the festival page; theme starts generating. **Since 12 Dec:** while the website is typed, a "From your website" panel previews the logo and brand colour it finds (read-only `POST /api/org/brand-preview`) on a phone preview of the real camera page; the button is "Create my festival page". |
| `/org/festivals/:id/setup` | **Building your look** | Shown right after create while `theme_status = generating`. Left: a checklist that ticks as the pipeline runs (reading site, logo + photo found, colors, fonts, building page). Right: phone preview of the festival home that starts as a grey skeleton and fades in photo, colors, title and button as steps finish. When ready: "Looks good, publish" or "Try another look" (regenerate). If `theme_status = failed` (site unreadable or blocked): "We couldn't read your website", optional vibe hint text, "Try again", or "Publish with the default look" (neutral theme with the uploaded cover + logo). **Since 12 Dec:** the checklist is reading the site, logo, colour, building the page (no fonts or photo). Failed: no vibe hint; the organizer picks a colour and uploads a logo by hand (live phone preview), then "Publish with this look", or "Try again". |
| `/org/festivals/:id` | **Festival dashboard** (neutral CROWDCUT style, not the festival theme; only the festival logo + name in the sidebar), tabs: | The festival box (top of the sidebar; the header on the phone) is a **festival switcher**: tap it for a dropdown of all your festivals (logo, name, Live/Draft · dates, the current one checked), pick one to open its dashboard on the same tab; "New festival" and "All festivals" at the bottom. **Layout:** desktop (md and up) has the 250 px sidebar and the tab content in a column centered in the space to its right (Listing and Settings 640 px, Theme 1000 px, Videos 1080 px, Media inbox 1200 px); the phone has no sidebar: the switcher header on top, content full width, and a bottom bar (Videos / Inbox / Look / Settings, Listing under Settings). |
| | · Listing | Edit name, website, city, start/end dates, cover and logo; "Published" toggle; "Save changes". **Artists** card (added on 12 Dec 2026 by Razvan's request): count ("42 artists"), chips with a small photo and remove ×, an "Add artist" field, **"Find artists on the website"** (busy state while it reads the site; "Couldn't find a lineup on the site" when it finds none) and "Save artists". The Media inbox shows the artist on each tile and in the viewer. |
| | · Theme | Phone preview of the themed festival home; color swatches (background, primary, text, surface) with hex; title and text font; button shape (pill / rounded / square); "Try another look" with a hint field ("darker photo, more green"); "Save and publish". Shows a spinner while `theme_status = generating`. **Since 12 Dec:** phone preview, the logo (uploaded, else from the site, with an upload to replace it), ONE colour swatch with hex, where it came from and a colour picker, "Re-fetch from website", "Save and publish". No fonts, button shape or hint (file 06). |
| | · Media inbox | Grid of submitted media with contributor name + avatar, filter chips (all / videos / photos / hidden), hide/unhide, play on tap. Header shows total clips, contributors and new today. **Since 12 Dec:** no filter chips; the grid shows every video, hidden ones included (dimmed with a "Hidden" badge, Unhide on the tile); photos are not listed. |
| | · Videos | Default tab. The latest finished video as a featured card: 9:16 (or 16:9) preview player, title, format, length, clip count, and three actions: **Download MP4**, **Share** (Web Share API with the file or its URL, so the festival posts it from its own phone or apps; no social API integration), **Copy link**. Under it the credited contributors (avatar stack + names). Below: "All videos" list with status per job (editing + progress %, ready + Download, waiting, failed + Retry). "New video" opens a quick 6-step modal (one question per screen, big tappable cards, progress bar): format (Reel 9:16 / Aftermovie 16:9 / Teaser) → days (multi-select Day 1–3 / All) → length (15/30/60 s, or 2/3 min for aftermovie) → vibe (Hype / Chill / Emotional: cut pace + royalty-free music mood) → extras toggles (auto captions, credits roll on by default, festival logo) → summary + Generate, which creates the job (file 08) and adds an "editing" row to the list. Demo-first: the answers go into the job request as-is. |

| | · Account | From the account menu at the bottom of the sidebar (Account settings / Switch festival / Invite teammate / Log out). Photo, name, role, email; team list with roles and "Invite teammate"; Log out. |

## Landing blocks

Each festival is a block shaped like a chat input bar: a squircle-cornered rectangle (radius 18 px, 20 px for the expanded one), 1 px border `#2A2A2A` (`#4A4A4A` on hover), `overflow: hidden`. The festival's cover photo fills the **whole block** (`object-fit: cover`; 180 px tall compact, 360 px expanded) and fades into black toward the bottom (overlay `linear-gradient(transparent 30–40%, rgba(0,0,0,.85) 70%, #000)`). On that black part, aligned to the **bottom-right corner**: festival name (white, 18 px / 24 px expanded) and under it city · dates in grey `#B0B0B0`. Dates format: `10–13 Jul`.

**Search bar:** under the header, always fully shown (never an icon that expands), sticky at the top while the list scrolls. Same chat-bar look: 54 px tall, radius 16 px, surface `#141414`, border `#2A2A2A`, search icon, placeholder "Search festivals, cities". Filters the list client-side by name and city as the user types; while a query is active, no block is expanded.

**Closest festival:** ask for browser geolocation on the landing page; the closest festival (by distance from lat/lng) is the expanded block. If location is denied or unknown, expand the festival that starts soonest and hide the distance pill.

## Shared UI rules

- Corners are squircles, not pills or circles (Bogdan, 7 Dec: "like the Claude app"). Use small radii with `corner-shape: squircle` where the browser supports it: blocks 18–20 px, search bar 16 px, buttons 12 px, small tags 8 px. No `border-radius: 999px` pills in the neutral UI.

- Themed routes (`/f/:slug/*`) take every color, font and radius from CSS variables (file 06). No hard-coded colors inside them.
- Non-themed routes (landing list, `/org/*`) use the neutral app style. Bogdan chose it on 7 Dec: minimal, black and white only, no accent color, so the switch into any festival theme looks smooth.

  | Token | Value |
  | --- | --- |
  | background | `#000000` |
  | text | `#FFFFFF` |
  | muted text | `#8A8A8A` |
  | lines / dividers | `#1F1F1F` |
  | surface (cards, selected row) | `#111111` |
  | primary button | white `#FFFFFF` with black text |
  | font (all text) | Space Grotesk 400/500/600/700 |

  The only color on the landing list is each festival's cover thumbnail. No gradients, glows or emoji in the neutral UI.
- App name, working title: **CROWDCUT** (wordmark: Space Grotesk 700, uppercase, letter-spacing 0.04em). OPEN: final name.
- Switch into a festival: on tap, the row's cover thumbnail grows into the festival home's hero (shared-element style) while the theme's CSS variables cross-fade from the neutral values (300 ms). "← all festivals" plays it in reverse.
- Loading and empty states on every list. Specifically:
  - Home search with no results: "No festivals match …", "Clear search".
  - Offline on a festival page: a top banner "No signal. N clips will send when you're back." and the upload waits (queue in client state, retry when `navigator.onLine` flips).
  - Dashboard before any clips: "You're live. Now get the crowd filming." with a QR code and the festival link (`/f/:slug`), Copy link, Download QR poster, Share; Videos shows "Your first video unlocks at 50 clips" (GUESS threshold).
