# 02 · Architecture

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js (App Router), TypeScript, React Server Components + route handlers |
| Styling | Tailwind CSS; per-festival theme applied through CSS variables (file 06) |
| Database, auth, files | Supabase: Postgres, Auth (magic link + anonymous), Storage |
| AI for theme generation | Anthropic API via `@anthropic-ai/sdk`; model from env `ANTHROPIC_MODEL`, default `claude-sonnet-5-5` |
| Validation | zod for every request body and every AI response |
| Site rendering for themes | Firecrawl API (`branding` + `screenshot` formats); Browserless as plan B (file 06) |
| HTML parsing | `cheerio` for `@font-face` and Google Fonts links in Firecrawl's raw HTML |
| Hosting | Vercel for the app; Supabase cloud project |
| Video engine | External service, owned by Razvan, reached over HTTP (file 08) |

## Components

```
Attendee phone ─┐                     ┌─ Supabase Postgres (data)
                ├─► Next.js app ──────┼─ Supabase Storage (media, avatars, covers, outputs)
Festival laptop ┘   (pages + /api)    ├─ Firecrawl + Anthropic API (theme generation)
                                      └─ Video engine  ◄── callback to /api/engine/callback
```

- Browsers upload media **directly to Supabase Storage** with signed upload URLs; files never pass through Next.js.
- The app talks to the video engine only through the contract in file 08.
- All writes go through `/api/*` route handlers using the Supabase service key, after checking the caller's session. Public reads (festival list, festival page) may use the anon key with row-level security.

## Folder layout

```
app/
  page.tsx                      # landing: black festival list
  f/[slug]/layout.tsx           # loads festival, injects theme CSS variables
  f/[slug]/page.tsx             # themed festival home
  f/[slug]/capture/page.tsx     # camera + add media
  f/[slug]/submit/page.tsx      # review, profile, consent, send
  f/[slug]/done/page.tsx
  org/login/page.tsx
  org/page.tsx                  # festival dashboard (list of own festivals)
  org/festivals/new/page.tsx
  org/festivals/[id]/page.tsx   # edit listing, theme, media, videos
  api/...                       # route handlers, see 04-api.md
lib/
  supabase/{client,server,admin}.ts
  theme/{schema,extract,generate,apply,contrast}.ts   # extract = Firecrawl
  engine/{client,signature}.ts
  validation/*.ts               # zod schemas shared by client and server
components/
supabase/
  migrations/0001_init.sql      # schema from 03-data-model.md
```

## Environment variables

| Name | Used for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser client |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only admin client |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Theme generation |
| `FIRECRAWL_API_KEY` | Rendering festival sites for themes |
| `THEME_EXTRACTOR`, `BROWSERLESS_TOKEN` | Optional plan B extractor (`firecrawl` default, or `browserless`) |
| `VIDEO_ENGINE_URL` | Base URL of the video engine |
| `VIDEO_ENGINE_SECRET` | Shared secret for signing requests both ways (file 08) |
| `APP_URL` | Public base URL, used to build the engine callback URL |
