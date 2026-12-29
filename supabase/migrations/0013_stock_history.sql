-- Prices for stocks the club hasn't pitched, so members can try any of them in the fund. One row a stock keeps thousands of histories small.
-- closes[1] is the close on first_day, then one entry for each later day SPY traded; null where the stock has no price.
create table public.stock_history (
  ticker text primary key check (ticker ~ '^[A-Z]{1,5}(\.[A-Z])?$'),
  name text not null check (length(name) between 1 and 120),
  first_day date not null,
  closes real[] not null,
  traded real not null default 0 -- average dollars traded a day lately, to list well-known names first
);
alter table public.stock_history enable row level security;
revoke all on public.stock_history from anon, authenticated;
grant all on public.stock_history to service_role;

-- Finds stocks by ticker or name. Pitched stocks that no longer trade are included. The server calls this after checking who is asking.
create function public.search_stocks(q text) returns table (ticker text, name text)
language sql stable security invoker set search_path = '' as $$
with k as (select lower(btrim(q)) as q),
stocks as (
  select h.ticker, h.name, h.traded from public.stock_history h
  union all
  select p.ticker, coalesce(max(p.company), p.ticker), 0 from public.pitches p
  where p.ticker is not null and not exists (select 1 from public.stock_history h where h.ticker = p.ticker)
    and exists (select 1 from public.prices c where c.ticker = p.ticker)
  group by p.ticker
)
select s.ticker, s.name from stocks s, k
where k.q <> '' and (starts_with(lower(s.ticker), k.q) or strpos(lower(s.name), k.q) > 0)
order by lower(s.ticker) = k.q desc, starts_with(lower(s.ticker), k.q) or starts_with(lower(s.name), k.q) desc, s.traded desc, s.ticker
limit 8
$$;
revoke execute on function public.search_stocks from public, anon, authenticated;
grant execute on function public.search_stocks to service_role;
notify pgrst, 'reload schema';
