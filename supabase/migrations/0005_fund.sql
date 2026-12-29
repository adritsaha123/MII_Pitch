-- The club fund: every measured pitch is one holding, long or short, reset to equal weights each day.
-- The newest holdings list can switch tickers off or weight them. Tickers it doesn't mention still count.
-- Runs as the caller, so people who can't read prices get an empty fund.
create function public.fund(p_hold boolean, p_team_only boolean, p_benchmark text)
returns jsonb language sql stable security invoker set search_path = '' as $$
with list as (
  select ticker, held, weight, avg(weight) over () as typical from public.holdings
  where list_id = (select id from public.holdings_lists order by created_at desc, id limit 1)
), pos as (
  select p.id, p.ticker, p.direction, f.entry_day, case when not p_hold then f.exit_day end as sold,
    case p.direction when 'short' then -1 else 1 end as sign, coalesce(h.weight, max(h.typical) over (), 1) as weight
  from public.pitch_performance f
  join public.pitches p on p.id = f.pitch_id
  left join list h on h.ticker = p.ticker
  where f.pitch_return is not null and coalesce(h.held, true) and (not p_team_only or p.kind = 'team')
), moves as (
  select ticker, day, adj_close / lag(adj_close) over (partition by ticker order by day) - 1 as r
  from public.prices where ticker in (select ticker from pos)
), daily as (
  select m.day, sum(pos.weight * pos.sign * m.r) / sum(pos.weight) as r, count(*) as n
  from pos join moves m on m.ticker = pos.ticker and m.day > pos.entry_day and (pos.sold is null or m.day <= pos.sold)
  where m.r is not null group by m.day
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
    select jsonb_agg(jsonb_build_object('id', pos.id, 'ticker', pos.ticker, 'direction', pos.direction, 'entry_day', pos.entry_day,
      'gain', round((now.adj_close / was.adj_close - 1) * pos.sign, 5), 'weight', pos.weight) order by pos.entry_day desc, pos.ticker)
    from pos cross join last
    join public.prices was on was.ticker = pos.ticker and was.day = pos.entry_day
    join public.prices now on now.ticker = pos.ticker and now.day = last.day
    join public.pitch_performance f on f.pitch_id = pos.id
    where p_hold or f.status = 'open'), '[]'),
  'pitches', (select count(*) from pos))
$$;
revoke execute on function public.fund from public, anon;
grant execute on function public.fund to authenticated, service_role;

create function public.save_holdings(p_rows jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_list uuid;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'Too many rows'; end if;
  insert into public.holdings_lists (uploaded_by) values ((select auth.uid())) returning id into v_list;
  insert into public.holdings (list_id, ticker, held, weight)
    select v_list, r.ticker, r.held, r.weight from jsonb_to_recordset(p_rows) as r(ticker text, held boolean, weight numeric);
  return v_list;
end $$;
revoke execute on function public.save_holdings from public, anon;
grant execute on function public.save_holdings to authenticated;
