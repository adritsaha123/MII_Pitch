-- Where a pitch known only from club meeting slides was found, and how its date was set.
alter table public.pitches add column source text check (length(source) <= 300);
alter table public.pitches drop constraint pitches_date_source_check;
alter table public.pitches add constraint pitches_date_source_check
  check (date_source in ('cover', 'file', 'admin', 'uploader', 'meeting', 'estimated'));

-- An account can be linked to one name in the record, and a name to one account.
alter table public.profiles add column member_id uuid unique references public.members (id) on delete set null;

create function public.claim_member(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from public.members where id = p_member) then raise exception 'no such name' using errcode = 'P0001'; end if;
  if exists (select 1 from public.profiles where member_id = p_member and id <> (select auth.uid())) then
    raise exception 'taken' using errcode = 'P0001';
  end if;
  update public.profiles set member_id = p_member where id = (select auth.uid()) and (member_id is null or member_id = p_member);
  if not found then raise exception 'already linked' using errcode = 'P0001'; end if;
end $$;

-- People can unlink themselves; an admin can unlink anyone.
create function public.release_member(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set member_id = null
    where member_id = p_member and (id = (select auth.uid()) or public.is_admin());
  if not found then raise exception 'not linked' using errcode = 'P0001'; end if;
end $$;
revoke execute on function public.claim_member, public.release_member from public, anon;
grant execute on function public.claim_member, public.release_member to authenticated;

-- Members may see returns. Raw prices stay closed to them.
drop function public.fund(boolean, boolean, text);
grant execute on function public.is_member() to service_role;
create or replace view public.pitch_performance with (security_invoker = false) as
select p.id as pitch_id, t.target_day, e.day as entry_day, x.day as exit_day,
  (x.adj_close / e.adj_close - 1) * s.sign as pitch_return,
  bx.adj_close / be.adj_close - 1 as sp500_return,
  case
    when e.day is null or x.day is null then 'no_price'
    when x.day < least(t.target_day, l.day) - 10 then 'stopped'   -- bought out or delisted
    when t.target_day > l.day then 'open'
    else 'complete'
  end as status
from public.pitches p
cross join lateral (select case p.direction when 'long' then 1 when 'short' then -1 end as sign,
  case when upper(p.exchange) in ('NYSE', 'NASDAQ', 'AMEX') then 'alpaca' else 'csv' end as source) s
cross join lateral (select (p.pitched_on + make_interval(months => floor(p.horizon_months)::int,
  days => round((p.horizon_months % 1) * 30)::int))::date as target_day) t
cross join lateral (select max(day) as day from public.prices where ticker = 'SPY') l
left join lateral (select day, adj_close from public.prices where ticker = p.ticker and source = s.source
  and day between p.pitched_on and p.pitched_on + 10 order by day limit 1) e on true
left join lateral (select day, adj_close from public.prices where ticker = p.ticker and source = s.source
  and day between e.day and least(t.target_day, l.day) order by day desc limit 1) x on true
left join lateral (select adj_close from public.prices where ticker = 'SPY' and day <= e.day order by day desc limit 1) be on true
left join lateral (select adj_close from public.prices where ticker = 'SPY' and day <= x.day order by day desc limit 1) bx on true
where current_user = 'service_role' or (select public.is_member());
revoke all on public.pitch_performance from anon, authenticated;
grant select on public.pitch_performance to authenticated, service_role;

-- Every price series, lined up with the market's trading days. Only the server may ask for it.
create function public.price_book() returns json
language sql stable security invoker set search_path = '' as $$
with days as (select day, (row_number() over (order by day) - 1)::int as i from public.prices where ticker = 'SPY'),
names as (select distinct ticker from public.prices)
select json_build_object(
  'days', (select json_agg(day order by i) from days),
  'series', (select json_object_agg(ticker, closes) from (
    select n.ticker, json_agg(p.adj_close order by d.i) as closes
    from names n cross join days d left join public.prices p on p.ticker = n.ticker and p.day = d.day
    group by n.ticker) s))
$$;
revoke execute on function public.price_book from public, anon, authenticated;
grant execute on function public.price_book to service_role;

create table public.stock_sectors (
  ticker text primary key check (ticker ~ '^[A-Z0-9.\-]{1,12}$'),
  sector text not null check (sector in ('Technology', 'Communication', 'Consumer discretionary', 'Consumer staples', 'Health care',
    'Financials', 'Industrials', 'Energy', 'Materials', 'Real estate', 'Utilities'))
);
alter table public.stock_sectors enable row level security;
create policy "members read" on public.stock_sectors for select to authenticated using ((select public.is_member()));
create policy "admins write" on public.stock_sectors for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.stock_sectors from anon, authenticated;
grant select, insert, update, delete on public.stock_sectors to authenticated;
grant all on public.stock_sectors to service_role;

-- What happened and when. The server writes it, admins read it, nobody edits it from the app.
create table public.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references public.profiles (id) on delete set null,
  kind text not null check (length(kind) <= 40),
  ok boolean not null default true,
  detail text check (length(detail) <= 500)
);
create index on public.events (at desc);
alter table public.events enable row level security;
create policy "admins read" on public.events for select to authenticated using ((select public.is_admin()));
revoke all on public.events from anon, authenticated;
grant select on public.events to authenticated;
grant all on public.events to service_role;
notify pgrst, 'reload schema';
