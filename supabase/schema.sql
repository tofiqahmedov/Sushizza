-- Sushizza — Supabase PostgreSQL Schema & Storage Bucket
-- Bu skripti Supabase Dashboard → SQL Editor bölməsinə yapışdırıb "Run" basın.

-- 1. Store settings (singleton row id = 1)
create table if not exists public.store_settings (
  id integer primary key check (id = 1),
  admin_password_hash text not null,
  profile_image_url text not null default '/assets/aistudio/image_9ed962ab.png',
  whatsapp_number text not null default '994603909696',
  splash_settings jsonb not null default '{"mode":"fixed","fixedSeconds":2.8,"randomSeconds":[1.8,2.5,3.2,4.0]}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. Products
create table if not exists public.products (
  id text primary key,
  name text not null,
  category text not null default 'Digər',
  price numeric(10, 2) not null default 0 check (price >= 0),
  discount_type text not null default 'none' check (discount_type in ('none', 'percent', 'fixed')),
  discount_value numeric(10, 2) not null default 0 check (discount_value >= 0),
  ingredients text not null default '',
  image_url text not null default '/assets/aistudio/image_9ed962ab.png',
  addons jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 3. Banners
create table if not exists public.banners (
  id text primary key,
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  media_url text not null,
  title text not null default '',
  duration_seconds numeric(6, 2) not null default 6 check (duration_seconds >= 1 and duration_seconds <= 20),
  trim_start numeric(8, 2) not null default 0 check (trim_start >= 0),
  trim_end numeric(8, 2) not null default 6 check (trim_end >= 0),
  hotspots jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 4. Promo codes
create table if not exists public.promos (
  id text primary key,
  code text not null unique,
  discount_type text not null default 'percent' check (discount_type in ('percent', 'fixed')),
  discount_value numeric(10, 2) not null check (discount_value > 0),
  min_order_amount numeric(10, 2),
  max_order_amount numeric(10, 2),
  max_discount_amount numeric(10, 2),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_banners_sort_order on public.banners (sort_order asc);
create index if not exists idx_products_created_at on public.products (created_at desc);
create index if not exists idx_promos_code_upper on public.promos (upper(code));

-- Row Level Security (server accesses with SUPABASE_SERVICE_ROLE_KEY only,
-- so admin_password_hash and inactive promo codes are never publicly exposed)
alter table public.store_settings enable row level security;
alter table public.products enable row level security;
alter table public.banners enable row level security;
alter table public.promos enable row level security;

-- 5. Public Storage Bucket for product images, banner images/videos, avatars, and receipt PNGs
insert into storage.buckets (id, name, public)
values ('sushizza-media', 'sushizza-media', true)
on conflict (id) do update set public = true;

-- Allow public read access strictly to objects in sushizza-media (uploads/writes remain server-only via service role)
drop policy if exists "Public read sushizza-media" on storage.objects;
create policy "Public read sushizza-media"
  on storage.objects for select
  using (bucket_id = 'sushizza-media');

-- Reload PostgREST schema cache immediately
notify pgrst, 'reload schema';
