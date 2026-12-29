-- The club fund: every measured pitch is one holding, long or short, reset to equal weights each day.
-- The newest holdings list can switch tickers off or weight them. Tickers it doesn't mention still count.
-- A listed weight belongs to the stock, so pitches of the same stock held together share it.
-- Runs as the caller, so people who can't read prices get an empty fund.
create or replace function public.fund(p_hold boolean, p_team_only boolean, p_benchmark text)
returns jsonb language sql stable security invoker set search_path = '' as $$
with list as (
  select ticker, held, weight, avg(weight) over () as typical from public.holdings
  where list_id = (select id from public.holdings_lists order by created_at desc, id limit 1)
), pos as (
  select p.id, p.ticker, p.direction, f.entry_day, case when not p_hold then f.exit_day end as sold,
    case p.direction when 'short' then -1 else 1 end as sign, coalesce(h.weight, max(h.typical) over (), 1) as weight, h.weight is not null as listed
  from public.pitch_performance f
  join public.pitches p on p.id = f.pitch_id
  left join list h on h.ticker = p.ticker
  where f.pitch_return is not null and coalesce(h.held, true) and (not p_team_only or p.kind = 'team')
), moves as (
  select ticker, day, adj_close / lag(adj_close) over (partition by ticker order by day) - 1 as r
  from public.prices where ticker in (select ticker from pos)
), shares as (
  select m.day, pos.sign * m.r as r,
    case when pos.listed then pos.weight / count(*) over (partition by m.day, pos.ticker) else pos.weight end as w
  from pos join moves m on m.ticker = pos.ticker and m.day > pos.entry_day and (pos.sold is null or m.day <= pos.sold)
  where m.r is not null
), daily as (
  select day, sum(w * r) / sum(w) as r, count(*) as n from shares group by day
), series as (
  select b.day, coalesce(d.n, 0) as n,
    exp(sum(ln(greatest(1 + coalesce(d.r, 0), 0.0001))) over (order by b.day)) - 1 as fund,
    b.adj_close / first_value(b.adj_close) over (order by b.day) - 1 as bench
  from public.prices b left join daily d on d.day = b.day
  where b.ticker = p_benchmark and b.day >= (select min(entry_day) from pos)
), last as (select max(day) as day from series)
select jsonb_build_object(
  'days', coalesce((select jsonb_agg(jsonb_build_array(day, round(fund::numeric, 5), round(bench, 5), n) order by day) from series), '[]'),
  'current', coalesce((
    select jsonb_agg(to_jsonb(c) order by c.entry_day desc, c.ticker) from (
    select pos.id, pos.ticker, pos.direction, pos.entry_day, round((now.adj_close / was.adj_close - 1) * pos.sign, 5) as gain,
      case when pos.listed then pos.weight / count(*) over (partition by pos.ticker) else pos.weight end as weight
    from pos cross join last
    join public.prices was on was.ticker = pos.ticker and was.day = pos.entry_day
    join public.prices now on now.ticker = pos.ticker and now.day = last.day
    join public.pitch_performance f on f.pitch_id = pos.id
    where p_hold or f.status = 'open') c), '[]'),
  'pitches', (select count(*) from pos))
$$;
revoke execute on function public.fund from public, anon;
grant execute on function public.fund to authenticated, service_role;
