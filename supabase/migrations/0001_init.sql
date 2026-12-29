-- Access model: signed-in users read club data; only admins change it.
-- Uploads and ingestion write through server code holding the service role.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create type public.app_role as enum ('member', 'admin');
create type public.direction as enum ('long', 'short');
create type public.pitch_kind as enum ('team', 'freshman');
create type public.deck_kind as enum ('final', 'draft', 'update', 'other');
create type public.deck_status as enum ('queued', 'processing', 'parsed', 'needs_review', 'failed');

-- The one non-umich address. Filled in by hand, never committed.
create table private.admin_allowlist (email text primary key check (email = lower(email)));
alter table private.admin_allowlist enable row level security;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  role public.app_role not null default 'member',
  created_at timestamptz not null default now()
);

create function private.enforce_email_domain() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is null or not (
    lower(new.email) ~ '^[^@[:space:]]+@umich\.edu$'
    or exists (select 1 from private.admin_allowlist a where a.email = lower(new.email))
  ) then
    raise exception 'Only umich.edu addresses can sign in';
  end if;
  return new;
end $$;

create trigger enforce_email_domain before insert or update of email on auth.users
  for each row execute function private.enforce_email_domain();

-- Admin is granted only once the address is confirmed, so an unverified sign-up gets nothing.
create function private.sync_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is null then return new; end if;
  insert into public.profiles (id, email, role)
  values (new.id, lower(new.email),
    case when exists (select 1 from private.admin_allowlist a where a.email = lower(new.email))
      then 'admin'::public.app_role else 'member'::public.app_role end)
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

create trigger sync_profile after insert or update of email, email_confirmed_at on auth.users
  for each row execute function private.sync_profile();

create function public.is_member() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = (select auth.uid())) $$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin') $$;

create table public.members (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(full_name) between 2 and 80),
  name_key text generated always as (lower(regexp_replace(full_name, '[^[:alnum:]]+', '', 'g'))) stored unique
);

create table public.pitches (
  id uuid primary key default gen_random_uuid(),
  company text,
  ticker text check (ticker ~ '^[A-Z0-9.\-]{1,12}$'),
  exchange text,
  direction public.direction,
  kind public.pitch_kind not null default 'team',
  pitched_on date,
  date_source text check (date_source in ('cover', 'file', 'admin')),
  horizon_min_months numeric check (horizon_min_months > 0),
  horizon_months numeric not null default 12 check (horizon_months > 0),
  horizon_assumed boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.pitch_presenters (
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete restrict,
  primary key (pitch_id, member_id)
);
create index on public.pitch_presenters (member_id);

create table public.decks (
  id uuid primary key default gen_random_uuid(),
  sha256 text not null unique check (sha256 ~ '^[0-9a-f]{64}$'),
  storage_path text not null unique,
  original_name text not null,
  pitch_id uuid references public.pitches (id) on delete set null,
  kind public.deck_kind not null default 'other',
  status public.deck_status not null default 'queued',
  extraction jsonb,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.decks (pitch_id);

create table public.review_flags (
  id uuid primary key default gen_random_uuid(),
  deck_id uuid not null references public.decks (id) on delete cascade,
  field text not null,
  reason text not null,
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  unique (deck_id, field)
);

create table public.prices (
  ticker text not null,
  day date not null,
  adj_close numeric not null check (adj_close > 0),
  source text not null check (source in ('alpaca', 'csv')),
  primary key (ticker, day)
);

-- The newest list decides ETF membership; with no list, every pitch counts.
create table public.holdings_lists (
  id uuid primary key default gen_random_uuid(),
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.holdings (
  list_id uuid not null references public.holdings_lists (id) on delete cascade,
  ticker text not null,
  held boolean not null,
  weight numeric check (weight > 0 and weight <= 1),
  primary key (list_id, ticker)
);

alter table public.profiles enable row level security;
create policy "read own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

do $$
declare t text;
begin
  foreach t in array array['members','pitches','pitch_presenters','prices','holdings_lists','holdings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "members read" on public.%I for select to authenticated using ((select public.is_member()))', t);
    execute format('create policy "admins write" on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end $$;

alter table public.decks enable row level security;
create policy "read finished or own decks" on public.decks for select to authenticated
  using ((select public.is_admin()) or uploaded_by = (select auth.uid())
    or (pitch_id is not null and (select public.is_member())));
create policy "admins write" on public.decks for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

alter table public.review_flags enable row level security;
create policy "admins only" on public.review_flags for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Explicit grants, so access does not depend on the project's "grant automatically" setting.
-- Row level security above still decides which rows; roles can only be changed by the service role.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.members, public.pitches, public.pitch_presenters, public.decks,
  public.review_flags, public.prices, public.holdings_lists, public.holdings to authenticated;
grant all on all tables in schema public to service_role;
revoke execute on function public.is_member(), public.is_admin() from public, anon;
grant execute on function public.is_member(), public.is_admin() to authenticated;

-- Private bucket with no client policies: reads and writes use short-lived signed URLs from the server.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('decks', 'decks', false, 52428800, array[
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/pdf']);
