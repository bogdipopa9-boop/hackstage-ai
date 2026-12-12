-- Role choice after sign-in (12 Dec): "How are you using CrowdCut?" -> attendee or festival.
-- profiles.kind defaults to 'attendee', so it can't say whether the person has chosen yet; this
-- marker does. Set (with kind) by POST /api/me/role through the service role (RLS stays SELECT-only).
-- Existing rows get NULL, so every current account sees the choice once on its next sign-in.
alter table profiles add column kind_chosen_at timestamptz;
