-- Role choice after sign-in (12 Dec): "How are you using CrowdCut?" -> attendee or festival.
-- profiles.kind defaults to 'attendee', so it can't say whether the person has chosen yet; this
-- marker does. Set (with kind) by POST /api/me/role through the service role (RLS stays SELECT-only).
alter table profiles add column kind_chosen_at timestamptz;

-- Festival accounts already chose: they signed up through the organizer flow. Mark them so they never
-- see the chooser (one tap on "I'm going to a festival" would otherwise cost them the dashboard).
-- Every other existing row stays NULL and sees the choice once on its next sign-in.
update profiles set kind_chosen_at = now() where kind = 'festival' and kind_chosen_at is null;
