-- Run in the Supabase SQL editor.
create extension if not exists pgcrypto;
create table api_tokens (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  token_hash text not null unique, created_at timestamptz default now());
create table sources (id uuid primary key default gen_random_uuid(), url text not null unique, caption text,
  status text not null default 'processing' check (status in ('processing','ready','no_place','failed')),
  place_ids uuid[] default '{}', created_at timestamptz default now());
create table places (id uuid primary key default gen_random_uuid(), google_place_id text unique, name_en text, name_zh text,
  address text, lat double precision, lng double precision, category text, created_at timestamptz default now());
create table inbox_items (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  source_id uuid not null references sources, place_id uuid references places,
  status text not null default 'processing' check (status in ('processing','ready','no_place','failed')),
  created_at timestamptz default now());
create index on inbox_items (user_id, created_at desc);
create table trips (id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users on delete cascade,
  name text not null, starts_on date, ends_on date);
create table trip_items (id uuid primary key default gen_random_uuid(), trip_id uuid not null references trips on delete cascade,
  place_id uuid not null references places, day date, start_time time, notes text, cost_twd integer);
alter table api_tokens enable row level security;   -- no policies: only the service role can touch tokens
alter table sources enable row level security;      alter table places enable row level security;
alter table inbox_items enable row level security;  alter table trips enable row level security; alter table trip_items enable row level security;
create policy "read places" on places for select to authenticated using (true);
create policy "read own sources" on sources for select to authenticated
  using (exists (select 1 from inbox_items i where i.source_id = sources.id and i.user_id = auth.uid()));
create policy "own inbox" on inbox_items for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own trips" on trips for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "own trip items" on trip_items for all to authenticated
  using (exists (select 1 from trips t where t.id = trip_id and t.owner_id = auth.uid()))
  with check (exists (select 1 from trips t where t.id = trip_id and t.owner_id = auth.uid()));

-- ===== v2: what the app UI needs =====
alter table places add column created_by uuid references auth.users on delete set null;
alter table places add column cost_twd integer;      -- null = not listed
alter table places add column open_text text;
drop policy "read places" on places;
create policy "read places" on places for select to authenticated using (created_by is null or created_by = auth.uid());
create policy "add own places" on places for insert to authenticated with check (created_by = auth.uid());

create table saved_places (user_id uuid not null references auth.users on delete cascade, place_id uuid not null references places on delete cascade,
  visited boolean not null default false, stick_x real, stick_y real, stick_r real, saved_at timestamptz default now(),
  primary key (user_id, place_id));
create table plan_items (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  place_id uuid not null references places on delete cascade, day date not null, start_time text not null,
  unique (user_id, place_id, day), unique (user_id, day, start_time));
create table expenses (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  amount integer not null check (amount > 0), category text not null, created_at timestamptz default now());
create table profiles (user_id uuid primary key references auth.users on delete cascade, monthly_cap integer not null default 20000 check (monthly_cap > 0));
alter table saved_places enable row level security; alter table plan_items enable row level security;
alter table expenses enable row level security;     alter table profiles enable row level security;
create policy "own saved" on saved_places for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own plan" on plan_items for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own expenses" on expenses for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own profile" on profiles for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
alter publication supabase_realtime add table inbox_items;   -- live inbox updates

-- ===== v3: daily-limit log and safer reel processing =====
-- Run this block once on an existing project (it is also part of a fresh install).
create table ingest_requests (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  url text not null, created_at timestamptz default now());
create index on ingest_requests (user_id, created_at desc);
alter table ingest_requests enable row level security;   -- no policies: only the server reads and writes it
alter table sources add column started_at timestamptz default now();   -- lets a stuck "processing" reel be retried
create index on inbox_items (source_id, status);
create index on api_tokens (user_id, created_at);
