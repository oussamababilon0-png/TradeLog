-- =============================================================================
-- TradeLog Cloud Schema, Row Level Security (RLS) & Private Storage Policies
-- Migration: 001_tradelog_schema.sql (Idempotent / Non-destructive)
-- =============================================================================
-- IMPORTANT: Run this script in Supabase Dashboard -> SQL Editor.
-- Never place SUPABASE_SERVICE_ROLE_KEY in the frontend application.
-- =============================================================================

-- 1. Helper trigger to keep updated_at accurate on every update
create or replace function public.tradelog_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  if new.updated_at is null or new.updated_at = old.updated_at then
    new.updated_at = now();
  end if;
  return new;
end;
$$;

-- 2. Trades table (composite PK (user_id, id) guarantees full tenant isolation)
create table if not exists public.trades (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  date text not null,
  mode text not null check (mode in ('live', 'backtest')),
  market_id text not null,
  outcome text not null check (outcome in ('win', 'loss', 'breakeven', 'pending')),
  pnl numeric,
  r_multiple numeric,
  data jsonb not null,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

create index if not exists idx_trades_user_updated on public.trades (user_id, updated_at desc);
create index if not exists idx_trades_user_date on public.trades (user_id, date desc);

drop trigger if exists trg_trades_updated_at on public.trades;
create trigger trg_trades_updated_at
  before update on public.trades
  for each row execute function public.tradelog_set_updated_at();

-- 3. User settings (account settings, custom strategies, custom markets)
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  account_settings jsonb not null default '{}'::jsonb,
  strategies jsonb not null default '[]'::jsonb,
  markets jsonb not null default '[]'::jsonb,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_user_settings_updated_at on public.user_settings;
create trigger trg_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.tradelog_set_updated_at();

-- 4. Daily journal notes
create table if not exists public.daily_notes (
  user_id uuid not null references auth.users(id) on delete cascade,
  date text not null,
  note text not null default '',
  bias_note text,
  mood text,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, date)
);

create index if not exists idx_daily_notes_user_updated on public.daily_notes (user_id, updated_at desc);

drop trigger if exists trg_daily_notes_updated_at on public.daily_notes;
create trigger trg_daily_notes_updated_at
  before update on public.daily_notes
  for each row execute function public.tradelog_set_updated_at();

-- 5. Trade attachment metadata (binary images live in private Storage bucket)
create table if not exists public.trade_attachments (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  trade_id text not null,
  name text not null,
  tag text not null check (tag in ('htf', 'ltf', 'before', 'after', 'markup')),
  caption text,
  mime_type text not null,
  size integer not null check (size >= 0),
  storage_path text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

create index if not exists idx_attachments_user_trade on public.trade_attachments (user_id, trade_id);
create index if not exists idx_attachments_user_updated on public.trade_attachments (user_id, updated_at desc);

drop trigger if exists trg_attachments_updated_at on public.trade_attachments;
create trigger trg_attachments_updated_at
  before update on public.trade_attachments
  for each row execute function public.tradelog_set_updated_at();

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) — Strictly isolated per authenticated user
-- =============================================================================

alter table public.trades enable row level security;
alter table public.trades force row level security;

alter table public.user_settings enable row level security;
alter table public.user_settings force row level security;

alter table public.daily_notes enable row level security;
alter table public.daily_notes force row level security;

alter table public.trade_attachments enable row level security;
alter table public.trade_attachments force row level security;

-- trades policies
drop policy if exists "trades_select_own" on public.trades;
create policy "trades_select_own" on public.trades
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "trades_insert_own" on public.trades;
create policy "trades_insert_own" on public.trades
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "trades_update_own" on public.trades;
create policy "trades_update_own" on public.trades
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "trades_delete_own" on public.trades;
create policy "trades_delete_own" on public.trades
  for delete to authenticated using (auth.uid() = user_id);

-- user_settings policies
drop policy if exists "settings_select_own" on public.user_settings;
create policy "settings_select_own" on public.user_settings
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "settings_insert_own" on public.user_settings;
create policy "settings_insert_own" on public.user_settings
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "settings_update_own" on public.user_settings;
create policy "settings_update_own" on public.user_settings
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "settings_delete_own" on public.user_settings;
create policy "settings_delete_own" on public.user_settings
  for delete to authenticated using (auth.uid() = user_id);

-- daily_notes policies
drop policy if exists "daily_notes_select_own" on public.daily_notes;
create policy "daily_notes_select_own" on public.daily_notes
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "daily_notes_insert_own" on public.daily_notes;
create policy "daily_notes_insert_own" on public.daily_notes
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "daily_notes_update_own" on public.daily_notes;
create policy "daily_notes_update_own" on public.daily_notes
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "daily_notes_delete_own" on public.daily_notes;
create policy "daily_notes_delete_own" on public.daily_notes
  for delete to authenticated using (auth.uid() = user_id);

-- trade_attachments policies
drop policy if exists "attachments_select_own" on public.trade_attachments;
create policy "attachments_select_own" on public.trade_attachments
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "attachments_insert_own" on public.trade_attachments;
create policy "attachments_insert_own" on public.trade_attachments
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "attachments_update_own" on public.trade_attachments;
create policy "attachments_update_own" on public.trade_attachments
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "attachments_delete_own" on public.trade_attachments;
create policy "attachments_delete_own" on public.trade_attachments
  for delete to authenticated using (auth.uid() = user_id);

-- =============================================================================
-- PRIVATE STORAGE BUCKET & RLS POLICIES (Images & Chart Attachments)
-- Path convention: {auth.uid()}/{trade_id}/{attachment_id}.{ext}
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'trade-attachments',
  'trade-attachments',
  false,
  10485760, -- 10 MB per image
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "storage_attachments_select_own" on storage.objects;
create policy "storage_attachments_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'trade-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "storage_attachments_insert_own" on storage.objects;
create policy "storage_attachments_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'trade-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "storage_attachments_update_own" on storage.objects;
create policy "storage_attachments_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'trade-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'trade-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "storage_attachments_delete_own" on storage.objects;
create policy "storage_attachments_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'trade-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
