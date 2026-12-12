# 03 · Data model

Postgres in Supabase. Put this in `supabase/migrations/0001_init.sql`. All ids are `uuid default gen_random_uuid()`, all tables have `created_at timestamptz default now()`.

## Tables

```sql
create type profile_kind   as enum ('attendee', 'festival');
create type media_type     as enum ('video', 'image');
create type media_status   as enum ('pending_upload', 'uploaded', 'approved', 'hidden');
create type theme_status   as enum ('none', 'generating', 'ready', 'failed');
create type job_status     as enum ('queued', 'sent', 'processing', 'done', 'failed');
create type output_kind    as enum ('aftermovie', 'reel');

-- One row per auth user (attendee or festival account)
create table profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  kind          profile_kind not null default 'attendee',
  display_name  text,                    -- shown in video credits
  avatar_path   text,                    -- storage path in bucket "avatars"
  notify_email  text,                    -- optional, attendee: "ping me when my video drops"
  role          text,                    -- festival accounts: 'organizer' | 'marketing' | 'content' | 'other'
  onboarded_at  timestamptz,             -- set when the onboarding screens are done
  -- 0008 (12 Dec), the /me/settings toggles:
  notify_festival_start boolean not null default true,   -- "Festival is starting" (stored; nothing sends it yet)
  notify_nearby         boolean not null default false,  -- "New festivals near you" (stored; nothing sends it yet)
  credit_name           boolean not null default true,   -- false: the credits say "a fan"
  credit_photo          boolean not null default true,   -- false: no picture in the credits
  created_at    timestamptz not null default now()
);

create table festivals (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references profiles(id),
  slug          text not null unique,    -- lowercase, a-z0-9-, from name
  name          text not null,
  website_url   text not null,
  cover_path    text,                    -- storage path in bucket "covers" (banner)
  logo_path     text,                    -- storage path in bucket "covers"; used by the theme fallback
  city          text not null,           -- shown on the landing block, e.g. 'Cluj-Napoca'
  starts_on     date not null,
  ends_on       date not null,
  lat           double precision,        -- festival site, for "closest to you"
  lng           double precision,
  theme         jsonb,                   -- Theme object, see 06-theme-generation.md
  theme_status  theme_status not null default 'none',
  theme_source  jsonb,                   -- SiteSignals from 06-theme-generation.md (debugging)
  is_published  boolean not null default false,
  created_at    timestamptz not null default now()
);

create table submissions (
  id              uuid primary key default gen_random_uuid(),
  festival_id     uuid not null references festivals(id) on delete cascade,
  contributor_id  uuid not null references profiles(id),
  consent_at      timestamptz not null,  -- when the consent box was ticked
  consent_text    text not null,         -- exact wording shown, copied at submit time
  submitted_at    timestamptz,           -- null until finalized
  created_at      timestamptz not null default now()
);

create table media (
  id              uuid primary key default gen_random_uuid(),
  submission_id   uuid not null references submissions(id) on delete cascade,
  festival_id     uuid not null references festivals(id) on delete cascade,  -- denormalized for queries
  contributor_id  uuid not null references profiles(id),                     -- denormalized
  type            media_type not null,
  storage_path    text not null,         -- bucket "media"
  mime_type       text not null,
  size_bytes      bigint,
  duration_s      numeric,               -- videos only, measured in the browser before upload
  width           int,
  height          int,
  status          media_status not null default 'pending_upload',
  created_at      timestamptz not null default now()
);

create table video_jobs (
  id              uuid primary key default gen_random_uuid(),
  festival_id     uuid not null references festivals(id) on delete cascade,
  requested_by    uuid not null references profiles(id),
  kind            output_kind not null default 'aftermovie',
  media_ids       uuid[] not null,       -- media sent to the engine
  status          job_status not null default 'queued',
  engine_job_id   text,                  -- id returned by the engine, if any
  progress        int,                   -- 0..100, optional, from engine
  error           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table video_outputs (
  id               uuid primary key default gen_random_uuid(),
  job_id           uuid not null references video_jobs(id) on delete cascade,
  festival_id      uuid not null references festivals(id) on delete cascade,
  kind             output_kind not null,
  storage_path     text not null,        -- bucket "outputs"
  thumbnail_path   text,
  duration_s       numeric,
  credited_ids     uuid[] not null,      -- profiles credited in the end card
  is_public        boolean not null default false,  -- shown on the festival page
  created_at       timestamptz not null default now()
);

create index on media (festival_id, status);
create index on video_jobs (festival_id, created_at desc);
create index on video_outputs (festival_id, created_at desc);
```

A trigger creates a `profiles` row for every new `auth.users` row (kind `attendee`). Signing up through `/org/login` sets kind `festival`.

**Artists** (added on 12 Dec 2026 by Razvan's request): migration `0005_artists.sql`.

```sql
alter table festivals add column artists jsonb;   -- line-up; null = never read from the site, [] = none found or all removed
alter table media add column artist_id text,      -- who the clip shows (fan's pick), null = not sure
                  add column artist_name text;    -- copied from the line-up when the clip is registered
```

`festivals.artists` is an array of at most 200 `{ id, name, image_url }`. `id` is the slug of the name, unique within the festival (`dj-snake`, then `dj-snake-2`); the server builds it, clients never send ids. `image_url` is an https photo taken from the festival's own site, or null. `media.artist_name` is a copy, so editing the line-up later never orphans a clip.

GUESS: festival teammates. A `festival_members (festival_id, profile_id, role, invited_email, accepted_at)` table lets the owner invite people from Account settings; owner-only checks become member checks. Skip it if time is short: single-owner festivals still work.

## Storage buckets

| Bucket | Public | Contents | Path pattern |
| --- | --- | --- | --- |
| `covers` | yes | Festival cover photos and logos | `{festival_id}/{uuid}.{ext}` |
| `avatars` | yes | Profile pictures (needed in credits) | `{profile_id}/{uuid}.{ext}` |
| `media` | no | Attendee videos and photos | `{festival_id}/{submission_id}/{media_id}.{ext}` |
| `outputs` | no, signed URLs | Finished videos from the engine | `{festival_id}/{job_id}/{output_id}.mp4` |

## Access rules (RLS)

| Table | Read | Write |
| --- | --- | --- |
| `festivals` | Anyone if `is_published`; owner always | Owner only |
| `profiles` | Own row; `display_name` + `avatar_path` readable by the owner of a festival the profile submitted to | Own row |
| `submissions`, `media` | The contributor (own rows); the festival owner (rows for their festival) | Contributor inserts own rows via API; festival owner may change `media.status` |
| `video_jobs` | Festival owner | API only (service role) |
| `video_outputs` | Festival owner; anyone if `is_public` | API only (service role) |

Media is approved automatically (`uploaded` counts as usable). The festival can hide items (`hidden`) from the dashboard. There is no moderation queue.
