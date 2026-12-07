# 05 · Screens

Mobile-first (design at 390 px wide), must also work on desktop for festival screens.

## Attendee

| Route | Screen | Details |
| --- | --- | --- |
| `/` | **Landing list** | Plain black page, white text, app name on top. One row per published festival: cover thumbnail + name. No festival styling here at all. Tap → `/f/:slug`. |
| `/f/:slug` | **Festival home** (themed) | Full reskin from the festival theme (file 06): logo or name, cover image as hero, one big button "Add your clips" → `/capture`. Below: public videos of this festival, if any. Small "← all festivals" link back to `/`. |
| `/f/:slug/capture` | **Capture** (themed) | Full-screen camera (file 07) with video/photo toggle, shutter, flip camera, and an **"Add videos"** button that opens the gallery picker. Tray of captured/added items with remove (×). "Next" → `/submit`. |
| `/f/:slug/submit` | **Submit** (themed) | Thumbnails of selected items. If the profile has no name or avatar: name field + avatar picker (camera or gallery). Consent checkbox (file 07) must be ticked. "Send" uploads with a progress bar per file. |
| `/f/:slug/done` | **Thanks** (themed) | "You're in. If your clip makes the cut, your name and photo appear at the end of the video." Buttons: "Add more" and "All festivals". |

Selected media between capture and submit live in client state (React context or zustand), not in the database.

## Festival

| Route | Screen | Details |
| --- | --- | --- |
| `/org/login` | **Login** | Email magic link. Neutral app styling. |
| `/org` | **My festivals** | List of own festivals with published state; "New festival" button. |
| `/org/festivals/new` | **Create listing** | Name, website link, cover photo upload. "Create" → `POST /api/festivals` → redirect to the festival page; theme starts generating. |
| `/org/festivals/:id` | **Festival dashboard**, tabs: | |
| | · Listing | Edit name, link, cover; publish toggle. |
| | · Theme | Live preview of the themed festival home and capture screen in a phone frame; "Regenerate" with optional hint text; simple editor for colors and fonts; "Save". Shows a spinner while `theme_status = generating`. |
| | · Media | Grid of submitted media with contributor name + avatar, filter by type, hide/unhide, play on tap. Count of contributors and items. |
| | · Videos | "Generate aftermovie" / "Generate reel" buttons, job list with status and progress, finished videos with player, download button, credited contributors, "Show on festival page" toggle. |

## Shared UI rules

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
- Loading and empty states on every list.
