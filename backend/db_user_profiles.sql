-- User profiles (scan + outfit state) for persistence across sessions.
-- Run in Supabase SQL editor after db_schema_sprint1.sql.

create table if not exists public.user_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  front_url text,
  side_url text,
  face_url text,
  measurements jsonb not null default '{}'::jsonb,
  calculated_math jsonb,
  survey jsonb,
  live_body_ratio text,
  avatar_url text,
  analysis_result jsonb,
  outfit_layers jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_user_profiles_user_latest
  on public.user_profiles (user_id, updated_at desc);

create index if not exists idx_user_profiles_user_id
  on public.user_profiles (user_id);

-- RLS: users can only access their own profile
alter table public.user_profiles enable row level security;

drop policy if exists "Users can manage own profile" on public.user_profiles;
create policy "Users can manage own profile"
  on public.user_profiles
  for all
  using (auth.uid()::text = user_id)
  with check (auth.uid()::text = user_id);
