-- User-provided Telegram handles are unverified hints. Direct messages require
-- a numeric chat ID established by a private /link command with a one-time code.
create table if not exists private.telegram_username_hints (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{5,32}$'),
  recorded_at timestamptz not null default now()
);

create unique index if not exists telegram_username_hints_casefold_idx
  on private.telegram_username_hints (lower(username));

revoke all on private.telegram_username_hints from public, anon, authenticated;

comment on table private.telegram_username_hints is
  'Unverified Telegram username hints supplied by class owner. Never use as a private message destination; require a linked numeric chat ID.';
