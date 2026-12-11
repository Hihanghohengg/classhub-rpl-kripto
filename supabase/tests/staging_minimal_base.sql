-- STAGING ONLY. Creates the smallest account schema needed to run
-- account_recovery_smoke.sql on an otherwise empty Supabase project.
-- It contains no production data or password hashes. Do not apply to main.
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  nickname text not null,
  npm text not null unique,
  birth_date date,
  role text not null default 'student',
  theme_preference text not null default 'system',
  font_size_preference text not null default 'normal',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_credentials (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  password_hash text not null,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.user_credentials enable row level security;
revoke all on public.user_credentials from anon, authenticated;
grant select on public.profiles to anon, authenticated;
create policy profiles_select on public.profiles for select to anon, authenticated using (true);
