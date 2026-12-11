create table if not exists private.mention_sessions (
  token_hash bytea primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists mention_sessions_profile_idx on private.mention_sessions(profile_id);
revoke all on private.mention_sessions from public, anon, authenticated;

create or replace function public.create_mention_session(p_npm text, p_password text)
returns text language plpgsql security definer set search_path = '' as $$
declare account_id uuid; code text;
begin
  select u.id into account_id from public.login_app_user(p_npm,p_password) u;
  if account_id is null then return null; end if;
  delete from private.mention_sessions s where s.expires_at <= now()
    or s.token_hash in (
      select old.token_hash from private.mention_sessions old
      where old.profile_id=account_id order by old.created_at desc offset 4
    );
  code := encode(extensions.gen_random_bytes(32),'hex');
  insert into private.mention_sessions(token_hash,profile_id,expires_at)
    values(extensions.digest(code,'sha256'),account_id,now()+interval '12 hours');
  return code;
end $$;

create or replace function public.mention_directory_session(p_token text)
returns table(id uuid, nickname text, full_name text, username text)
language plpgsql security definer set search_path = '' as $$
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return; end if;
  if not exists(select 1 from private.mention_sessions s
    where s.token_hash=extensions.digest(p_token,'sha256') and s.expires_at>now()) then return; end if;
  return query select p.id,p.nickname,p.full_name,h.username from private.telegram_username_hints h
    join public.profiles p on p.id=h.profile_id order by p.nickname;
end $$;

create or replace function public.dispatch_announcement_mentions_session(p_token text,p_announcement_id uuid)
returns table(chat_id bigint,handle text)
language plpgsql security definer set search_path = '' as $$
declare author_id uuid; message text; recipients integer; quota private.mention_quota%rowtype;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return; end if;
  select s.profile_id into author_id from private.mention_sessions s
    where s.token_hash=extensions.digest(p_token,'sha256') and s.expires_at>now();
  if author_id is null then return; end if;
  select a.content into message from public.announcements a
    where a.id=p_announcement_id and a.created_by=author_id;
  if message is null then return; end if;
  select count(*) into recipients from private.telegram_username_hints h
    where message ~* ('(^|[^A-Za-z0-9_])@'||h.username||'([^A-Za-z0-9_]|$)');
  if recipients>5 then raise exception 'Maksimal lima tag per pengumuman'; end if;
  insert into private.mention_quota(profile_id) values(author_id) on conflict do nothing;
  select * into quota from private.mention_quota q where q.profile_id=author_id for update;
  if quota.window_started_at<=now()-interval '1 hour' then
    update private.mention_quota q set window_started_at=now(),sends=0 where q.profile_id=author_id;
    quota.sends:=0;
  end if;
  if quota.sends>=10 then raise exception 'Batas tag tercapai'; end if;
  insert into private.announcement_mention_dispatches(announcement_id)
    values(p_announcement_id) on conflict do nothing;
  if not found then return; end if;
  update private.mention_quota q set sends=sends+1 where q.profile_id=author_id;
  return query select a.chat_id,h.username from private.telegram_username_hints h
    join private.telegram_accounts a on a.profile_id=h.profile_id
    where h.profile_id<>author_id and
      message ~* ('(^|[^A-Za-z0-9_])@'||h.username||'([^A-Za-z0-9_]|$)');
end $$;

revoke all on function public.create_mention_session(text,text),
  public.mention_directory_session(text),
  public.dispatch_announcement_mentions_session(text,uuid) from public,anon,authenticated;
grant execute on function public.create_mention_session(text,text),
  public.mention_directory_session(text),
  public.dispatch_announcement_mentions_session(text,uuid) to service_role;
