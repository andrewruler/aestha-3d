-- Sprint 1 persistence schema for Supabase Postgres
-- Run these in Supabase SQL editor.

create extension if not exists vector with schema extensions;

create table if not exists public.user_preferences (
  user_id text primary key,
  notifications boolean not null default true,
  quality_mode boolean not null default true,
  save_history boolean not null default true,
  tutorial_completed boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.user_preferences
  add column if not exists tutorial_completed boolean not null default false;

create table if not exists public.wardrobe_looks (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  image_url text not null,
  garment_name text not null default 'Untitled Look',
  job_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_wardrobe_user_created
  on public.wardrobe_looks (user_id, created_at desc);

alter table public.wardrobe_looks
  add column if not exists metadata jsonb not null default '{}'::jsonb;

create table if not exists public.activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  text text not null,
  tone text not null default 'info',
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_user_created
  on public.activity_events (user_id, created_at desc);

create table if not exists public.tryon_jobs (
  job_id text primary key,
  user_id text not null,
  status text not null,
  garment_image_url text,
  category text,
  result_image_url text,
  error_message text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_tryon_user_updated
  on public.tryon_jobs (user_id, updated_at desc);

-- Phase 3: Cart persistence (optional; backend falls back to in-memory)
create table if not exists public.user_cart (
  user_id text primary key,
  items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Scalable catalog inventory backing /catalog
create table if not exists public.garments (
  id uuid primary key default gen_random_uuid(),
  external_id text,
  name text not null,
  brand text not null,
  price text not null default '',
  category text not null check (category in ('tops', 'bottoms', 'one-pieces')),
  image_url text not null,
  label text not null,
  source text not null default 'manual',
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.garments
  add column if not exists embedding extensions.vector(768);

drop index if exists idx_garments_source_external;
create unique index if not exists idx_garments_source_external
  on public.garments (source, external_id);

create index if not exists idx_garments_active_category
  on public.garments (is_active, category, updated_at desc);

create index if not exists idx_garments_label
  on public.garments (label);

create index if not exists idx_garments_embedding_cosine
  on public.garments
  using ivfflat (embedding extensions.vector_cosine_ops)
  with (lists = 100);

alter table public.garments enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'garments'
      and policyname = 'Allow public read access'
  ) then
    create policy "Allow public read access"
      on public.garments
      for select
      using (is_active = true);
  end if;
end
$$;

create or replace function public.match_garments(
  query_embedding extensions.vector(768),
  match_count int default 6,
  filter_category text default null,
  min_similarity float default 0.0
)
returns table (
  id uuid,
  external_id text,
  brand text,
  name text,
  price text,
  image_url text,
  label text,
  category text,
  source text,
  is_active boolean,
  similarity float
)
language sql
stable
as $$
  select
    g.id,
    g.external_id,
    g.brand,
    g.name,
    g.price,
    g.image_url,
    g.label,
    g.category,
    g.source,
    g.is_active,
    (1 - (g.embedding <=> query_embedding))::float as similarity
  from public.garments g
  where g.is_active = true
    and g.embedding is not null
    and (filter_category is null or g.category = filter_category)
    and (1 - (g.embedding <=> query_embedding)) >= min_similarity
  order by g.embedding <=> query_embedding
  limit greatest(1, match_count);
$$;

grant execute on function public.match_garments(extensions.vector(768), int, text, float)
to anon, authenticated, service_role;
