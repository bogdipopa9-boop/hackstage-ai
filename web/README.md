# CROWDCUT web app

Festival-goers film or upload clips on a festival's own themed page; organizers get a dashboard with a
media inbox and ask an AI video engine for aftermovies and reels. Next.js 16 (App Router) + Supabase.
The binding spec is [`../spec/`](../spec/), the build plan with rulings is
[`../docs/plans/2026-12-12-app-mvp.md`](../docs/plans/2026-12-12-app-mvp.md), screen mockups are in
[`../design/mockups/`](../design/mockups/).

## Try it in 2 minutes (demo mode, no accounts)

```bash
export PATH="$HOME/.nvm/versions/node/v24.14.1/bin:$PATH"   # Node 24 (or any Node 24 on PATH)
npm ci
npm run dev            # http://localhost:3000
```

With no Supabase env vars the app runs in **demo mode**: the landing page lists three built-in festivals
(Beach, Please!, Untold, Electric Castle, themed as in UI v2) from [`lib/demo/festivals.json`](lib/demo/festivals.json).
On a festival page the camera, flip, hold-to-film, review and trim all work for real in the browser;
"Submit" runs a simulated upload (nothing leaves the device) and shows the sent screens.

**Sign-in first:** opening the app signed out shows the sign-in screen at `/` (Create account: name, email,
password; or Sign in). In demo mode any email and a password of 8+ characters works: the name and email
stay in this browser and a `cc_demo_fan` flag cookie says "signed in". Fan pages (`/f/:slug`, `/me`) send a
signed-out visitor to `/?next=<page>` and come back after sign-in. Right after sign-in or sign-up, an
account that never chose sees "How are you using CrowdCut?": "I'm going to a festival" (home) or "I run a
festival" (`/org`; in demo mode this also signs in to the demo dashboard). The answer is saved once
(`profiles.kind` + `kind_chosen_at` via `POST /api/me/role`; demo mode: the profile in this browser and a
`cc_demo_role` cookie), and later sign-ins go straight to home or `/org`. Log out returns to `/`.

**Organizer side in demo mode:** `/org/login` signs in with any email and a password of 8+ characters: `POST
/api/demo/login` sets an httpOnly `cc_demo_org` cookie for 7 days, and the demo organizer owns the three
built-in festivals (published, theme ready, no clips yet, so the dashboard shows its empty state with the
QR code). Changes are not saved: the organizer's write routes answer 409 `demo_mode` and the screen shows
"Demo mode: changes aren't saved. Connect Supabase to save." Log out clears the cookie. All of this keys
off `isDemoMode()` only (no Supabase env): with Supabase configured `/api/demo/login` is a 404 and the
cookie is ignored.

**On a phone** (same Wi-Fi as the Mac): `npm run dev:phone`, open the `https://<mac-ip>:3000` address it
prints and accept the certificate warning once. The camera needs HTTPS outside `localhost`; the script
makes a throwaway self-signed certificate in `.certs/` (nothing goes into the keychain).

## Full setup (real uploads, organizer dashboard)

1. Create a Supabase project. In the SQL editor run, in order, every file in
   [`supabase/migrations/`](supabase/migrations/) (`0001` … `0008`; `0005_artists.sql` adds the festival
   line-up and the artist each clip shows; `0006_signup_profile.sql` copies the sign-up name into the profile;
   `0007_kind_chosen.sql` marks whether the account answered "How are you using CrowdCut?";
   `0008_fan_settings.sql` adds the fan settings toggles: notifications and name/photo in the credits).
2. Auth settings:
   - **Email provider: on, "Confirm email": off** (fans and organizers sign in with email + password;
     sign-up signs in straight away). Anonymous sign-ins are not used since 12 Dec.
   - **Redirect URLs** (only for the parked magic link): `http://localhost:3000/auth/callback**` and your
     deployed origin's `/auth/callback**`.
   - **Rate limits:** raise the sign-up / sign-in limits above the default before a live demo; a crowd
     behind one venue Wi-Fi shares an IP.
3. `cp .env.example .env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`. For AI themes also `ANTHROPIC_API_KEY` and `FIRECRAWL_API_KEY`.
4. `npm run seed`: creates the demo organizer `organizer@crowdcut.demo` and the three demo festivals
   (published, themed, covers copied into storage). To sign in to the dashboard, give it a password:
   `SEED_ORGANIZER_PASSWORD=<8+ chars> npm run seed` (optionally `SEED_ORGANIZER_EMAIL=you@example.com`),
   then sign in at `/org/login`. Safe to re-run.
5. `npm run dev`.

Supabase's free plan caps uploads at 50 MB per file; the in-app camera records at most 1080p at 5 Mbit/s
and photos are downscaled on the device, so normal clips stay under that.

## Video engine

Out of scope for this app; it only hands clips over and gets videos back ([spec 08](../spec/08-video-engine-handoff.md)).
With `VIDEO_ENGINE_URL` unset, an in-app **mock engine** ([`lib/engine/mock.ts`](lib/engine/mock.ts))
answers every job: processing after 5 s, done after 10 s with the first uploaded clip as the "video".
To switch to the real engine set only:

| Variable | Value |
| --- | --- |
| `VIDEO_ENGINE_URL` | Base URL of the engine (the app POSTs `…/jobs`) |
| `VIDEO_ENGINE_SECRET` | Shared HMAC secret for requests and callbacks |
| `APP_URL` | This app's public URL, for the callback `APP_URL/api/engine/callback` |

Each clip in the job request carries `trim_start_s` / `trim_end_s` (null when untrimmed): the review
screen's trim is metadata, the engine applies it.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on :3000 |
| `npm run dev:phone` | Dev server over HTTPS on the LAN, for the phone camera |
| `npm run build` | Production build (works with no env vars) |
| `npm test` | Unit tests (vitest) |
| `npm run typecheck` | `tsc --noEmit` (run `build` once first so Next generates its route types) |
| `npm run lint` | ESLint |
| `npm run seed` | Demo organizer + festivals into Supabase (reads `.env.local`) |

## Known limits

- Lists and counts read at most 1,000 rows and job requests put every clip id in one query: fine for a
  demo, needs paging before a festival with thousands of clips.
- Engine callbacks are signed but not replay-protected (no timestamp); tighten together with the real
  engine.
- A theme run killed by the 60 s function limit can leave a festival "generating"; the setup screen and
  Theme tab offer "Try again" after 90 s.
- Not built yet (noted in the mockups): Instagram-style locked recording after 5 s, double-tap to flip.
