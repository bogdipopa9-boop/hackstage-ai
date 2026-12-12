-- Dashboard modal answers (format, days, length, vibe, extras) passed to the engine as-is.
alter table video_jobs add column options jsonb;
