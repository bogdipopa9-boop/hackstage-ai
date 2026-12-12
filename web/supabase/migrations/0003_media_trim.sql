-- Trim as metadata (Task 5b): the browser stores which part of a video to keep, in seconds.
-- Null = untrimmed. Validated on registration (0 <= start < end <= duration_s); the engine applies it.
alter table media
  add column trim_start_s numeric,
  add column trim_end_s numeric;
