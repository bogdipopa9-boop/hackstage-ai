-- CROWDCUT initial schema (spec/03-data-model.md)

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

-- ---------------------------------------------------------------------------
-- auth.users -> profiles trigger
-- ---------------------------------------------------------------------------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, kind)
  values (
    new.id,
    case when new.raw_user_meta_data ->> 'kind' = 'festival'
      then 'festival'::profile_kind else 'attendee'::profile_kind end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row-level security
-- The service role bypasses RLS; all writes that the spec marks "API only"
-- have no policy for authenticated/anon users.
-- ---------------------------------------------------------------------------
alter table profiles      enable row level security;
alter table festivals     enable row level security;
alter table submissions   enable row level security;
alter table media         enable row level security;
alter table video_jobs    enable row level security;
alter table video_outputs enable row level security;

-- Helper: does the current user own this festival? (security definer avoids RLS recursion)
create function public.is_festival_owner(fid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from festivals where id = fid and owner_id = auth.uid());
$$;

-- profiles: own row; owners can read profiles that submitted to their festivals
create policy profiles_select_own on profiles for select using (id = auth.uid());
create policy profiles_select_contributor on profiles for select using (
  exists (
    select 1 from submissions s
    where s.contributor_id = profiles.id and public.is_festival_owner(s.festival_id)
  )
);
create policy profiles_update_own on profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- festivals: public if published, owner always; owner writes
create policy festivals_select on festivals for select using (is_published or owner_id = auth.uid());
create policy festivals_insert_owner on festivals for insert with check (owner_id = auth.uid());
create policy festivals_update_owner on festivals for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy festivals_delete_owner on festivals for delete using (owner_id = auth.uid());

-- submissions: contributor (own) and festival owner read; contributor inserts own
create policy submissions_select on submissions for select
  using (contributor_id = auth.uid() or public.is_festival_owner(festival_id));
create policy submissions_insert_own on submissions for insert with check (contributor_id = auth.uid());

-- media: contributor (own) and festival owner read; contributor inserts own; owner changes status
create policy media_select on media for select
  using (contributor_id = auth.uid() or public.is_festival_owner(festival_id));
create policy media_insert_own on media for insert with check (contributor_id = auth.uid());
create policy media_update_owner on media for update
  using (public.is_festival_owner(festival_id)) with check (public.is_festival_owner(festival_id));

-- video_jobs: owner reads; writes through the service role only
create policy video_jobs_select_owner on video_jobs for select using (public.is_festival_owner(festival_id));

-- video_outputs: owner reads; anyone if public; writes through the service role only
create policy video_outputs_select on video_outputs for select
  using (is_public or public.is_festival_owner(festival_id));

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values
  ('covers',  'covers',  true),
  ('avatars', 'avatars', true),
  ('media',   'media',   false),
  ('outputs', 'outputs', false);

-- Public read for covers and avatars. media/outputs get no policies: they are
-- reached only through signed URLs / signed uploads created by the service role.
create policy covers_public_read  on storage.objects for select using (bucket_id = 'covers');
create policy avatars_public_read on storage.objects for select using (bucket_id = 'avatars');
