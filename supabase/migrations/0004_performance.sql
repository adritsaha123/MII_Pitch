-- Prices stay admin-only until Alpaca gives written consent to display its data.
drop policy "members read" on public.prices;

-- What each pitch returned over its horizon, next to the S&P 500 (SPY) over the same days.
-- Runs as the caller, so anyone who can't read prices gets empty results.
create view public.pitch_performance with (security_invoker = true) as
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
left join lateral (select adj_close from public.prices where ticker = 'SPY' and day <= x.day order by day desc limit 1) bx on true;
revoke all on public.pitch_performance from anon, authenticated;
grant select on public.pitch_performance to authenticated, service_role;
