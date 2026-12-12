-- Accounts for everyone (added on 12 Dec 2026 at Razvan's request): fans and festivals sign up with
-- name + email + password, then pick "I'm here to film" or "I run a festival". Anonymous sign-in is no
-- longer used by the app. Nothing in 0004_hardening.sql is relaxed: the sign-up trigger keeps exactly its
-- festival rule, and the same rule now also guards a later switch to a festival account.

-- ---------------------------------------------------------------------------
-- 1. Sign-up trigger: same kind rule as 0004, plus the name typed on the sign-up form
--    (auth.signUp options.data.display_name), so the profile has it even when the account is only
--    finished later through the confirmation email. Same limits as PUT /api/me (trimmed, 1-40 chars).
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, kind, display_name)
  values (
    new.id,
    case when new.raw_user_meta_data ->> 'kind' = 'festival'
              and not coalesce(new.is_anonymous, false)
              and new.email is not null
      then 'festival'::profile_kind else 'attendee'::profile_kind end,
    nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 40), '')
  );
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. "I run a festival" happens after sign up, so the profile row already exists and the trigger above
--    can't decide it. POST /api/me/festival-account updates profiles.kind with the service role; this
--    guard applies the 0004 rule to that update (and to any other writer): only a real, non-anonymous
--    user with an email may become a festival account. Clients still have no write policy on profiles.
-- ---------------------------------------------------------------------------
create or replace function public.guard_profile_kind() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'festival' and old.kind is distinct from 'festival' then
    if not exists (
      select 1 from auth.users u
      where u.id = new.id
        and not coalesce(u.is_anonymous, false)
        and u.email is not null
    ) then
      raise exception 'festival accounts need an email sign-up' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_kind on public.profiles;
create trigger profiles_guard_kind
  before update of kind on public.profiles
  for each row execute function public.guard_profile_kind();
