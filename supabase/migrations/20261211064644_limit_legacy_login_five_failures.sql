-- Add an account-scoped, temporary five-failure limit without changing existing
-- profiles or password hashes. Never apply the reset-style supabase/schema.sql
-- to an existing project.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.app_login_attempts (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  failures integer not null default 0 check (failures between 0 and 5),
  window_started_at timestamptz not null default now(),
  locked_until timestamptz
);
revoke all on private.app_login_attempts from public, anon, authenticated;

create or replace function public.login_app_user(p_npm text, p_password text)
returns table (
  id uuid,
  full_name text,
  nickname text,
  npm text,
  birth_date date,
  role text,
  theme_preference text,
  font_size_preference text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid;
  stored_hash text;
  attempt private.app_login_attempts%rowtype;
  checked_at timestamptz := clock_timestamp();
begin
  -- Invalid identifiers cannot allocate tracking rows.
  if p_npm is null or p_npm !~ '^[0-9]{10}$' or
     p_password is null or length(p_password) > 1024 then
    return;
  end if;

  select p.id, c.password_hash into account_id, stored_hash
  from public.profiles p
  join public.user_credentials c on c.profile_id = p.id
  where p.npm = p_npm;

  if account_id is null then
    -- Use a real bcrypt operation for unknown accounts as well.
    perform extensions.crypt(p_password, '$2a$12$abcdefghijklmnopqrstuu');
    return;
  end if;

  -- Serialize concurrent attempts for this account before checking the limit.
  insert into private.app_login_attempts (profile_id)
  values (account_id)
  on conflict (profile_id) do nothing;

  select * into attempt from private.app_login_attempts a
  where a.profile_id = account_id for update;

  if attempt.locked_until > checked_at then
    return;
  end if;

  if attempt.window_started_at <= checked_at - interval '15 minutes' then
    update private.app_login_attempts a
    set failures = 0, window_started_at = checked_at, locked_until = null
    where a.profile_id = account_id;
    attempt.failures := 0;
  end if;

  if stored_hash = extensions.crypt(p_password, stored_hash) then
    delete from private.app_login_attempts a where a.profile_id = account_id;
    return query select p.id, p.full_name, p.nickname, p.npm, p.birth_date,
      p.role, p.theme_preference, p.font_size_preference
    from public.profiles p where p.id = account_id;
    return;
  end if;

  update private.app_login_attempts a
  set failures = least(a.failures + 1, 5),
      locked_until = case when a.failures + 1 >= 5
        then checked_at + interval '15 minutes' else null end
  where a.profile_id = account_id;
end;
$$;

revoke all on function public.login_app_user(text, text) from public;
grant execute on function public.login_app_user(text, text) to anon, authenticated;
