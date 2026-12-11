-- This additive migration keeps existing accounts and hashes intact. The
-- public RPCs are restricted to the server-side service role.
create table if not exists private.telegram_accounts (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  chat_id bigint not null unique check (chat_id > 0),
  telegram_user_id bigint not null unique check (telegram_user_id > 0),
  linked_at timestamptz not null default now()
);

create table if not exists private.account_recovery_tokens (
  token_hash bytea primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  purpose text not null check (purpose in ('link', 'reset')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists account_recovery_profile_purpose_idx
  on private.account_recovery_tokens (profile_id, purpose);

create table if not exists private.account_reset_quota (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  requests integer not null default 0 check (requests between 0 and 3)
);

revoke all on private.telegram_accounts, private.account_recovery_tokens,
  private.account_reset_quota from public, anon, authenticated;

create or replace function public.issue_telegram_link_code(p_npm text, p_password text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  account_id uuid;
  code text;
begin
  select u.id into account_id from public.login_app_user(p_npm, p_password) u;
  if account_id is null or exists (
    select 1 from private.telegram_accounts a where a.profile_id = account_id
  ) then return null; end if;

  -- Prevent a valid password from being used to generate unlimited codes.
  if exists (
    select 1 from private.account_recovery_tokens t
    where t.profile_id = account_id and t.purpose = 'link'
      and t.created_at > now() - interval '1 minute'
  ) then return null; end if;

  delete from private.account_recovery_tokens t
  where t.profile_id = account_id and t.purpose = 'link';
  code := encode(extensions.gen_random_bytes(24), 'hex');
  insert into private.account_recovery_tokens
    (token_hash, profile_id, purpose, expires_at)
  values (extensions.digest(code, 'sha256'), account_id, 'link', now() + interval '10 minutes');
  return code;
end;
$$;

create or replace function public.confirm_telegram_link_code(
  p_code text, p_chat_id bigint, p_telegram_user_id bigint
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  account_id uuid;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{48}$' or
     p_chat_id is null or p_chat_id <= 0 or
     p_telegram_user_id is null or p_telegram_user_id <= 0 then return false; end if;

  select t.profile_id into account_id from private.account_recovery_tokens t
  where t.token_hash = extensions.digest(p_code, 'sha256')
    and t.purpose = 'link' and t.expires_at > now() for update;
  if account_id is null then return false; end if;

  insert into private.telegram_accounts(profile_id, chat_id, telegram_user_id)
  values (account_id, p_chat_id, p_telegram_user_id)
  on conflict do nothing;
  if not found then return false; end if;

  delete from private.account_recovery_tokens t
  where t.profile_id = account_id and t.purpose = 'link';
  return true;
end;
$$;

create or replace function public.issue_password_reset_code(p_npm text)
returns table (code text, chat_id bigint)
language plpgsql security definer set search_path = '' as $$
declare
  account_id uuid;
  destination bigint;
  quota private.account_reset_quota%rowtype;
  new_code text;
begin
  if p_npm is null or p_npm !~ '^[0-9]{10}$' then return; end if;
  select p.id, a.chat_id into account_id, destination
  from public.profiles p join private.telegram_accounts a on a.profile_id = p.id
  where p.npm = p_npm;
  if account_id is null then return; end if;

  insert into private.account_reset_quota(profile_id) values (account_id)
    on conflict (profile_id) do nothing;
  select * into quota from private.account_reset_quota q
    where q.profile_id = account_id for update;
  if quota.window_started_at <= now() - interval '1 hour' then
    update private.account_reset_quota q set window_started_at = now(), requests = 0
    where q.profile_id = account_id;
    quota.requests := 0;
  end if;
  if quota.requests >= 3 or exists (
    select 1 from private.account_recovery_tokens t
    where t.profile_id = account_id and t.purpose = 'reset'
      and t.created_at > now() - interval '1 minute'
  ) then return; end if;

  update private.account_reset_quota q set requests = requests + 1
    where q.profile_id = account_id;
  delete from private.account_recovery_tokens t
    where t.profile_id = account_id and t.purpose = 'reset';
  new_code := encode(extensions.gen_random_bytes(24), 'hex');
  insert into private.account_recovery_tokens
    (token_hash, profile_id, purpose, expires_at)
  values (extensions.digest(new_code, 'sha256'), account_id, 'reset', now() + interval '10 minutes');
  return query select new_code, destination;
end;
$$;

create or replace function public.complete_password_reset(p_code text, p_new_password text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  account_id uuid;
  destination bigint;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{48}$' or
     p_new_password is null or length(p_new_password) < 12 or
     octet_length(p_new_password) > 72 then return null; end if;
  select t.profile_id, a.chat_id into account_id, destination
  from private.account_recovery_tokens t
  join private.telegram_accounts a on a.profile_id = t.profile_id
  where t.token_hash = extensions.digest(p_code, 'sha256')
    and t.purpose = 'reset' and t.expires_at > now() for update of t;
  if account_id is null then return null; end if;

  update public.user_credentials c
    set password_hash = extensions.crypt(p_new_password, extensions.gen_salt('bf', 12))
    where c.profile_id = account_id;
  if not found then return null; end if;
  delete from private.account_recovery_tokens t where t.profile_id = account_id;
  delete from private.app_login_attempts a where a.profile_id = account_id;
  return destination;
end;
$$;

revoke all on function public.issue_telegram_link_code(text,text),
  public.confirm_telegram_link_code(text,bigint,bigint),
  public.issue_password_reset_code(text),
  public.complete_password_reset(text,text) from public, anon, authenticated;
grant execute on function public.issue_telegram_link_code(text,text),
  public.confirm_telegram_link_code(text,bigint,bigint),
  public.issue_password_reset_code(text),
  public.complete_password_reset(text,text) to service_role;
