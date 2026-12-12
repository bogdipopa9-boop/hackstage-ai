-- Fan settings (12 Dec): the toggles on /me/settings. Written by PUT /api/me through the service role
-- (RLS on profiles stays SELECT-only for the user). Defaults match the screen's first look.
--   notify_festival_start  "Festival is starting": a nudge on day 1 to send clips (stored; nothing sends it yet)
--   notify_nearby          "New festivals near you": at most once a month (stored; nothing sends it yet)
--   credit_name            "Show my name": off -> the credits say "a fan"
--   credit_photo           "Show my photo": off -> no picture in the credits (the initial on a plain circle)
alter table profiles
  add column notify_festival_start boolean not null default true,
  add column notify_nearby         boolean not null default false,
  add column credit_name           boolean not null default true,
  add column credit_photo          boolean not null default true;
