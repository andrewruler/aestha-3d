-- Garments Pro: multi-image, rich metadata catalog for elite AI stylist.
-- Run in Supabase SQL Editor after db_schema_sprint1.sql (uses same extensions).

-- Single source of truth: flat-lay for FASHN, gallery for UI.
create table if not exists public.garments_pro (
  id uuid primary key default gen_random_uuid(),
  external_id text,
  name text not null,
  brand text not null,
  price text not null default '',
  category text not null check (category in ('tops', 'bottoms', 'one-pieces')),
  label text not null,
  source text not null default 'manual',
  is_active boolean not null default true,

  -- Flat-lay / ghost mannequin only → sent to FASHN try-on.
  tryon_image_url text not null,

  -- On-model, lifestyle, detail shots → UI gallery only.
  gallery_urls text[] not null default '{}',

  -- Rich metadata for Gemini stylist and product detail UI.
  technical_features text[] not null default '{}',
  materials jsonb not null default '[]'::jsonb,
  fit_profile jsonb not null default '{}'::jsonb,

  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_garments_pro_source_external
  on public.garments_pro (source, external_id)
  where external_id is not null;

create index if not exists idx_garments_pro_active_category
  on public.garments_pro (is_active, category, updated_at desc);

create index if not exists idx_garments_pro_label
  on public.garments_pro (label);

-- Optional: semantic search on garments_pro (add embedding column + RPC if you use it).
alter table public.garments_pro
  add column if not exists embedding extensions.vector(768);

create index if not exists idx_garments_pro_embedding_cosine
  on public.garments_pro
  using ivfflat (embedding extensions.vector_cosine_ops)
  with (lists = 100);

alter table public.garments_pro enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'garments_pro' and policyname = 'Allow public read garments_pro'
  ) then
    create policy "Allow public read garments_pro"
      on public.garments_pro for select using (is_active = true);
  end if;
end
$$;

-- RPC: match garments by embedding (for /analyze semantic matches).
create or replace function public.match_garments_pro(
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
  tryon_image_url text,
  gallery_urls text[],
  technical_features text[],
  materials jsonb,
  fit_profile jsonb,
  label text,
  category text,
  source text,
  is_active boolean,
  similarity float
)
language sql stable
as $$
  select
    g.id,
    g.external_id,
    g.brand,
    g.name,
    g.price,
    g.tryon_image_url,
    g.gallery_urls,
    g.technical_features,
    g.materials,
    g.fit_profile,
    g.label,
    g.category,
    g.source,
    g.is_active,
    (1 - (g.embedding <=> query_embedding))::float as similarity
  from public.garments_pro g
  where g.is_active = true
    and g.embedding is not null
    and (filter_category is null or g.category = filter_category)
    and (1 - (g.embedding <=> query_embedding)) >= min_similarity
  order by g.embedding <=> query_embedding
  limit greatest(1, match_count);
$$;

grant execute on function public.match_garments_pro(extensions.vector(768), int, text, float)
  to anon, authenticated, service_role;
