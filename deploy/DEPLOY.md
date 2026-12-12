# Deploying CROWDCUT to https://crowdcut.dialoger.ai

Only the Next.js app runs on the VPS (Docker). The database and storage are Supabase cloud.

1. **DNS.** At the dialoger.ai DNS provider add an `A` record `crowdcut` -> the VPS IPv4, and an `AAAA` record -> its IPv6 (only if IPv6 works on the box).
2. **Docker.** Install Docker Engine and the compose plugin (`docker compose version` must work). The build downloads Google Fonts, so the VPS needs outbound internet.
3. **Clone.** `git clone <repo> && cd <repo> && git checkout app/deploy` (or whichever branch is released).
4. **Env.** `cp deploy/.env.example deploy/.env` and fill it in (`chmod 600`). Supabase URL, anon key and service-role key: Supabase dashboard -> Project Settings -> API, or `web/.env.local` after `npm run supabase:setup`. `NEXT_PUBLIC_*` are baked in at build time. The other keys (Anthropic, Firecrawl, video engine) are runtime. `APP_URL=https://crowdcut.dialoger.ai`.
5. **Proxy.** Pick one.
   - **A. Existing proxy** (the box already serves dialoger.ai on 80/443). The app listens on `127.0.0.1:3100`.
     - nginx: use `deploy/nginx-crowdcut.conf`, then `certbot --nginx -d crowdcut.dialoger.ai`.
     - Caddy on the host: `crowdcut.dialoger.ai { reverse_proxy 127.0.0.1:3100 }`.
     - Traefik (example, only if the app joins Traefik's network and the published port is dropped):
       `traefik.enable=true`, `traefik.http.routers.crowdcut.rule=Host(`crowdcut.dialoger.ai`)`, `traefik.http.routers.crowdcut.tls.certresolver=<yours>`, `traefik.http.services.crowdcut.loadbalancer.server.port=3000`.
   - **B. Bundled Caddy** (nothing else on 80/443): `cd deploy && docker compose --profile caddy up -d`. Add `COMPOSE_PROFILES=caddy` to `.env` so `deploy.sh` starts it too. Caddy gets the certificate by itself once DNS points here.
6. **Deploy.** `sh deploy/deploy.sh` (pulls, builds, starts, checks `127.0.0.1:3100`). Safe to re-run.
7. **Supabase Auth.** Redirect URL `https://crowdcut.dialoger.ai/auth/callback**` must be allowed (it comes from `web/supabase/config.toml`, which arrives when the Supabase setup work is merged into this branch; check Authentication -> URL Configuration, and set Site URL).
8. **Smoke test.** Landing page loads over https; `/org/login` sends a magic link and it signs in; on a phone the camera opens over https and an upload completes. After clicking the magic link you land on https://crowdcut.dialoger.ai/org, not 0.0.0.0 (needs `APP_URL` set).

**Update:** `sh deploy/deploy.sh`.
**Roll back:** `git log --oneline`, `git checkout <good-sha>` (or `git reset --hard`), then `cd deploy && docker compose up -d --build`. Note `deploy.sh` runs `git pull`, which needs a branch checked out.
**Logs:** `cd deploy && docker compose logs -f crowdcut`.
