# Supabase setup (one command)

You never handle keys by hand.

1. Log in once (opens a browser, token goes into your keychain):

   ```sh
   ~/.local/bin/supabase login
   ```

2. From `web/`:

   ```sh
   npm run supabase:setup
   ```

Then restart `npm run dev`.

## What the script does

- Uses your first Supabase organization (creates one called `crowdcut` if you have none).
- Creates the project `crowdcut-demo` in `eu-central-1`, or reuses it if it exists. The generated database password and the project ref go into `web/.env.local` right away, so a re-run reuses them.
- Waits until the project is `ACTIVE_HEALTHY`.
- Writes `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` into `web/.env.local` (mode 600, other lines such as `ANTHROPIC_API_KEY` are kept). Nothing secret is printed.
- Links the project, applies `supabase/migrations/*` (`db push`) and the auth settings in `supabase/config.toml` (`config push`).
- Runs `npm run seed` (set `SEED_ORGANIZER_EMAIL=you@example.com` first to own the demo festivals with your address).

It is safe to re-run at any time.

## Auth settings (supabase/config.toml)

Email + password sign-in with no email verification (sign-up returns a session at once), minimum password length 8, anonymous sign-ins on with a raised rate limit (300/hour) for crowd demos. Magic-link emails are not used for now, so the free-tier email limit does not matter.

Redirect URLs allowed: `http://localhost:3000` and `https://crowdcut.dialoger.ai` (`/auth/callback` and `/**`). `site_url` stays `http://localhost:3000`.

To add another origin later, add `https://your-origin/auth/callback` and `https://your-origin/**` to `additional_redirect_urls` in `supabase/config.toml`, then run `npm run supabase:setup` again (or only `~/.local/bin/supabase config push --project-ref <ref>`).

## Free-tier caveats

- Free projects pause after a week of inactivity. Restore it in the dashboard (`https://supabase.com/dashboard/project/<ref>`).
- If you switch magic links back on: the built-in email service only sends to members of your Supabase organization, at a low hourly rate. Add teammates to the org or configure custom SMTP (e.g. Resend) first.
