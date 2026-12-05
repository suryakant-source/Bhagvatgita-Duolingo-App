-- Gita Yoga · Supabase schema
-- Run this once in the Supabase SQL editor of your project (SQL Editor → New query → paste → Run).
-- Safe to re-run: everything uses IF NOT EXISTS / OR REPLACE.

-- One row per user: their whole game state as JSON, newest-wins on updated_at.
create table if not exists public.progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

-- Profile shell for future social features (leaderboards, friend streaks).
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

-- Keep updated_at honest on every write.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists progress_touch on public.progress;
create trigger progress_touch
  before update on public.progress
  for each row execute function public.touch_updated_at();

-- Row-level security: a user can only ever read or write their own rows.
alter table public.progress enable row level security;
alter table public.profiles enable row level security;

drop policy if exists "progress own rows" on public.progress;
create policy "progress own rows" on public.progress
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "profiles own row" on public.profiles;
create policy "profiles own row" on public.profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
