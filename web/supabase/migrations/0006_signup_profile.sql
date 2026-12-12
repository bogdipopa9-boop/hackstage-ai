-- Email + password sign-up (12 Dec): the fan sign-in screen at `/` asks for the name, so there is no
-- /welcome step any more. supabase.auth.signUp({ options: { data: { display_name } } }) puts it in
-- auth.users.raw_user_meta_data; copy it into the profile and mark the fan as onboarded.
--
-- Same function as 0004 otherwise: a 'festival' profile still needs a real (non-anonymous) email
-- sign-up. Organizers sign up without a name (kind: 'festival'), so they stay not onboarded and go
-- to /org/welcome as before. The name is trimmed and capped at 40 characters (DISPLAY_NAME_MAX in
-- lib/limits.ts); blank means no name and not onboarded.

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  signup_name text := nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 40), '');
begin
  insert into public.profiles (id, kind, display_name, onboarded_at)
  values (
    new.id,
    case when new.raw_user_meta_data ->> 'kind' = 'festival'
              and not coalesce(new.is_anonymous, false)
              and new.email is not null
      then 'festival'::profile_kind else 'attendee'::profile_kind end,
    signup_name,
    case when signup_name is not null then now() end
  );
  return new;
end;
$$;
