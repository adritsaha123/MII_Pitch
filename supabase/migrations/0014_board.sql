-- Board positions, the official portfolio, resources and the portfolio challenge.
create extension if not exists btree_gist with schema extensions;

-- A position belongs to a confirmed sign-in address, never to a member name, because people pick their own name.
-- It can be given before the person first signs in. Admins hold every position.
create table public.board_seats (
  position text not null check (position in ('operations', 'recruitment', 'investments', 'external', 'education')),
  email text not null check (email ~ '^[a-z0-9._+\-]{1,64}@umich\.edu$'),
  added_at timestamptz not null default now(),
  primary key (position, email)
);

create function public.has_position(p_position text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.board_seats s join public.profiles p on p.email = s.email
    where p.id = (select auth.uid()) and s.position = p_position)
$$;
revoke execute on function public.has_position from public, anon;
grant execute on function public.has_position to authenticated;

alter table public.board_seats enable row level security;
create policy "read own seats" on public.board_seats for select to authenticated
  using (email = (select p.email from public.profiles p where p.id = (select auth.uid())) or (select public.is_admin()));
create policy "admins write" on public.board_seats for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- What the club officially holds. Only VP Investments changes it. A stock can't be held twice at once.
create table public.official_positions (
  id uuid primary key default gen_random_uuid(),
  ticker text not null check (ticker ~ '^[A-Z0-9.\-]{1,12}$'),
  direction public.direction not null default 'long',
  weight numeric not null check (weight > 0 and weight <= 1),
  bought_on date not null check (bought_on >= '2016-01-04'),
  sold_on date,
  note text check (length(note) <= 300),
  added_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (sold_on > bought_on),
  exclude using gist (ticker with =, daterange(bought_on, sold_on, '[)') with &&)
);
alter table public.official_positions enable row level security;
create policy "members read" on public.official_positions for select to authenticated using ((select public.is_member()));
create policy "investments write" on public.official_positions for all to authenticated
  using ((select public.has_position('investments'))) with check ((select public.has_position('investments')));

-- Study material. A row is either a web link or a PDF in the private bucket below.
create table public.resources (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('banking', 'hedge_fund', 'case_study')),
  title text not null check (length(title) between 1 and 120),
  url text check (length(url) <= 600 and url ~ '^https://[^[:space:]<>"]+$'),
  path text unique check (path ~ '^[0-9a-f\-]{36}\.pdf$'),
  added_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((url is null) <> (path is null))
);
alter table public.resources enable row level security;
create policy "members read" on public.resources for select to authenticated using ((select public.is_member()));
create policy "education write" on public.resources for all to authenticated
  using ((select public.has_position('education'))) with check ((select public.has_position('education')));

-- One portfolio a person. The server writes it, so nobody can backdate an entry or skip the checks.
create table public.challenge_entries (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  mix jsonb not null,
  base jsonb not null,
  reason text not null check (length(reason) between 1 and 2000),
  submitted_at timestamptz not null default now()
);
alter table public.challenge_entries enable row level security;
create policy "read own or education" on public.challenge_entries for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_position('education')));

revoke all on public.board_seats, public.official_positions, public.resources, public.challenge_entries from anon, authenticated;
grant select on public.board_seats, public.official_positions, public.resources, public.challenge_entries to authenticated;
grant insert (position, email), delete on public.board_seats to authenticated;
grant insert (ticker, direction, weight, bought_on, sold_on, note), update (sold_on), delete on public.official_positions to authenticated;
grant insert (section, title, url, path), delete on public.resources to authenticated;
grant all on public.board_seats, public.official_positions, public.resources, public.challenge_entries to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resources', 'resources', false, 52428800, array['application/pdf']);

-- Decks and resources share the free 1 GB of storage.
create function public.storage_used() returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum((metadata->>'size')::bigint), 0)::bigint from storage.objects where bucket_id in ('decks', 'resources')
$$;
revoke execute on function public.storage_used from public, anon, authenticated;
grant execute on function public.storage_used to service_role;

create or replace function public.start_upload(p_user uuid, p_name text, p_bytes bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_used bigint;
begin
  perform pg_advisory_xact_lock(hashtext('mii-upload'));
  if (select count(*) from public.upload_tickets where user_id = p_user and created_at > now() - interval '1 day') >= 20 then
    raise exception 'daily limit' using errcode = 'P0001';
  end if;
  if (select count(*) from public.upload_tickets where user_id = p_user and claimed_at is null and created_at > now() - interval '2 hours') >= 5 then
    raise exception 'unfinished' using errcode = 'P0001';
  end if;
  v_used := public.storage_used();
  select v_used + coalesce(sum(bytes), 0) into v_used from public.upload_tickets where claimed_at is null and created_at > now() - interval '3 hours';
  if v_used + p_bytes > 950000000 then raise exception 'storage full' using errcode = 'P0001'; end if;
  insert into public.upload_tickets (user_id, name, bytes) values (p_user, p_name, p_bytes) returning id into v_id;
  return v_id;
end $$;
notify pgrst, 'reload schema';
