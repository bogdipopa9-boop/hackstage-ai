-- Artists (added 12 Dec at Razvan's request). The festival's line-up, so fans can say who they
-- filmed and the video engine can cut reels per artist.

-- festivals.artists: [{ "id": "dj-snake", "name": "DJ Snake", "image_url": "https://..." | null }]
--   null = never extracted, [] = none found (or the organizer removed them all). Max 200 (lib/artists.ts).
alter table festivals
  add column artists jsonb,
  add constraint festivals_artists_is_array
    check (artists is null or (jsonb_typeof(artists) = 'array' and jsonb_array_length(artists) <= 200));

-- media.artist_id / artist_name: who the clip shows, chosen on the attendee's artist picker. The
-- name is copied at upload time so later line-up edits don't orphan clips. Both null = not sure.
alter table media
  add column artist_id text,
  add column artist_name text,
  add constraint media_artist_name_length check (artist_name is null or char_length(artist_name) <= 80);

-- Per-artist reels pick clips by artist.
create index if not exists media_festival_artist_idx on media (festival_id, artist_id) where artist_id is not null;
