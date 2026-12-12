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
- Creates the project `crowdcut-demo` in `eu-central-1`, or reuses it if it exists. The generated database password is saved first, then the project ref, both in `web/.env.local` right away, so a re-run reuses them.
- Waits until the project is `ACTIVE_HEALTHY`.
- Writes `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` into `web/.env.local` (mode 600, other lines such as `ANTHROPIC_API_KEY` are kept). Nothing secret is printed.
- Links the project, applies `supabase/migrations/*` (`db push`) and the auth settings in `supabase/config.toml` (`config push`).
- Runs `npm run seed` (set `SEED_ORGANIZER_EMAIL=you@example.com` first to own the demo festivals with your address).

It is safe to re-run at any time.

## Auth settings (supabase/config.toml)

Email + password sign-in with no email verification (sign-up returns a session at once), minimum password length 8, anonymous sign-ins off (the app no longer uses them), and a sign-in/sign-up limit of 300 per 5 minutes per IP, since a festival crowd shares one venue wifi address. Magic-link emails are not used for now, so the free-tier email limit does not matter.

Redirect URLs allowed: `http://localhost:3000` and `https://crowdcut.dialoger.ai` (`/auth/callback` and `/**`). `site_url` stays `http://localhost:3000`.

To add another origin later, add `https://your-origin/auth/callback` and `https://your-origin/**` to `additional_redirect_urls` in `supabase/config.toml`, then run `npm run supabase:setup` again (or only `~/.local/bin/supabase config push --project-ref <ref>`).

`supabase/config.toml` is the source of truth for auth settings. `config push` fills in defaults for anything it does not declare, so it overwrites auth settings you changed in the dashboard. Change them in the file instead.

The database password is passed to `projects create` with `--db-password` (the CLI documents no env var for it), so it is briefly visible in the process list. That is local, short-lived, and only matters on a shared machine.

If you lose `SUPABASE_DB_PASSWORD`, reset it in the dashboard (Project Settings > Database) and paste it into `web/.env.local` as `SUPABASE_DB_PASSWORD=...`.

## Deploying to https://crowdcut.dialoger.ai

`site_url` in `supabase/config.toml` must become `https://crowdcut.dialoger.ai` on deploy (it is `http://localhost:3000` for now), then run `npm run supabase:setup` or `config push` again. The deployed redirect URLs are already allowed.

## Free-tier caveats

- Free projects pause after a week of inactivity. Restore it in the dashboard (`https://supabase.com/dashboard/project/<ref>`).
- If you switch magic links back on: the built-in email service only sends to members of your Supabase organization, at a low hourly rate. Add teammates to the org or configure custom SMTP (e.g. Resend) first.
