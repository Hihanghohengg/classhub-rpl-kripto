create table if not exists private.announcement_mention_dispatches (
  announcement_id uuid primary key references public.announcements(id) on delete cascade,
  sent_at timestamptz not null default now()
);
revoke all on private.announcement_mention_dispatches from public, anon, authenticated;
create table if not exists private.mention_quota (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  sends integer not null default 0
);
revoke all on private.mention_quota from public, anon, authenticated;

create or replace function public.mention_directory(p_npm text, p_password text)
returns table (id uuid, nickname text, full_name text, username text)
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.login_app_user(p_npm,p_password)) then return; end if;
  return query
  select p.id, p.nickname, p.full_name, h.username
  from private.telegram_username_hints h join public.profiles p on p.id=h.profile_id
  order by p.nickname;
end $$;

create or replace function public.dispatch_announcement_mentions(
  p_npm text, p_password text, p_announcement_id uuid)
returns table (chat_id bigint, handle text)
language plpgsql security definer set search_path = '' as $$
declare author_id uuid; message text; recipients integer; quota private.mention_quota%rowtype;
begin
  select u.id into author_id from public.login_app_user(p_npm,p_password) u;
  if author_id is null then return; end if;
  select a.content into message from public.announcements a
   where a.id=p_announcement_id and a.created_by=author_id;
  if message is null then return; end if;
  select count(*) into recipients from private.telegram_username_hints h
   where message ~* ('(^|[^A-Za-z0-9_])@' || h.username || '([^A-Za-z0-9_]|$)');
  if recipients > 5 then raise exception 'Maksimal lima tag per pengumuman'; end if;
  insert into private.mention_quota(profile_id) values(author_id) on conflict do nothing;
  select * into quota from private.mention_quota q where q.profile_id=author_id for update;
  if quota.window_started_at <= now() - interval '1 hour' then
    update private.mention_quota q set window_started_at=now(), sends=0 where q.profile_id=author_id;
    quota.sends := 0;
  end if;
  if quota.sends >= 10 then raise exception 'Batas tag tercapai. Coba lagi nanti.'; end if;
  insert into private.announcement_mention_dispatches(announcement_id)
    values (p_announcement_id) on conflict do nothing;
  if not found then return; end if;
  update private.mention_quota q set sends=sends+1 where q.profile_id=author_id;
  return query select a.chat_id, h.username from private.telegram_username_hints h
    join private.telegram_accounts a on a.profile_id=h.profile_id
    where h.profile_id <> author_id
      and message ~* ('(^|[^A-Za-z0-9_])@' || h.username || '([^A-Za-z0-9_]|$)');
end $$;

revoke all on function public.mention_directory(text,text),
 public.dispatch_announcement_mentions(text,text,uuid) from public, anon, authenticated;
grant execute on function public.mention_directory(text,text),
 public.dispatch_announcement_mentions(text,text,uuid) to service_role;
