-- Hardening after the server review (12 Dec).

-- ---------------------------------------------------------------------------
-- 1. Bucket limits. The API validates the size and type a client *declares*; these make Storage
--    enforce them on the bytes actually uploaded through the signed URLs. Values mirror
--    lib/limits.ts (MAX_VIDEO_BYTES = 200 MB, MAX_IMAGE_BYTES = 20 MB, VIDEO_/IMAGE_MIME_TYPES).
--    The project's global upload limit still applies on top (50 MB on the free plan).
-- ---------------------------------------------------------------------------
update storage.buckets
set file_size_limit = 209715200,  -- 200 MB (videos; photos are re-checked at 20 MB by the API)
    allowed_mime_types = array[
      'video/mp4', 'video/quicktime', 'video/webm',
      'image/jpeg', 'image/png', 'image/heic', 'image/webp'
    ]
where id = 'media';

update storage.buckets
set file_size_limit = 20971520,   -- 20 MB
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/svg+xml']  -- logos may be SVG
where id = 'covers';

update storage.buckets
set file_size_limit = 20971520,   -- 20 MB
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
where id = 'avatars';

-- ---------------------------------------------------------------------------
-- 2. Festival accounts need a real (non-anonymous) email sign-up. Before this, any client could
--    call signInAnonymously({ options: { data: { kind: 'festival' } } }) and become an organizer.
--    Same function as 0001 otherwise.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, kind)
  values (
    new.id,
    case when new.raw_user_meta_data ->> 'kind' = 'festival'
              and not coalesce(new.is_anonymous, false)
              and new.email is not null
      then 'festival'::profile_kind else 'attendee'::profile_kind end
  );
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Storage: public buckets serve public URLs without any policy. The SELECT policies from 0001
--    only added the ability to list() every object (e.g. every profile id in "avatars"), so drop them.
--    Server code lists with the service role, which bypasses RLS.
-- ---------------------------------------------------------------------------
drop policy if exists covers_public_read  on storage.objects;
drop policy if exists avatars_public_read on storage.objects;

-- ---------------------------------------------------------------------------
-- 4. video_outputs: public rows are readable only while their festival is published
--    (matches GET /api/festivals/:slug/public-outputs). The owner still reads everything.
-- ---------------------------------------------------------------------------
drop policy if exists video_outputs_select on video_outputs;
create policy video_outputs_select on video_outputs for select
  using (
    public.is_festival_owner(festival_id)
    or (
      is_public
      and exists (select 1 from festivals f where f.id = video_outputs.festival_id and f.is_published)
    )
  );
