-- Saves one reviewed deck in a single transaction. Runs as the caller, so row level security still applies.
create function public.save_review(
  p_deck uuid, p_company text, p_ticker text, p_exchange text, p_direction public.direction,
  p_date date, p_horizon numeric, p_presenters text[]
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_pitch uuid; v_member uuid; v_name text;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if cardinality(p_presenters) > 30 then raise exception 'Too many presenters'; end if;
  select pitch_id into v_pitch from public.decks where id = p_deck for update;
  if not found then raise exception 'Deck not found'; end if;
  if v_pitch is null then
    insert into public.pitches (ticker) values (p_ticker) returning id into v_pitch;
    update public.decks set pitch_id = v_pitch, kind = 'final' where id = p_deck;
  end if;
  update public.pitches set company = nullif(p_company, ''), ticker = p_ticker, exchange = p_exchange,
    direction = p_direction, date_source = case when pitched_on is distinct from p_date then 'admin' else date_source end,
    pitched_on = p_date, horizon_months = coalesce(p_horizon, 12), horizon_assumed = p_horizon is null,
    horizon_min_months = case when horizon_months = p_horizon then horizon_min_months end
  where id = v_pitch;
  delete from public.pitch_presenters where pitch_id = v_pitch;
  foreach v_name in array p_presenters loop
    insert into public.members (full_name) values (v_name) on conflict (name_key) do nothing;
    select id into v_member from public.members
      where name_key = lower(regexp_replace(v_name, '[^[:alnum:]]+', '', 'g'));
    insert into public.pitch_presenters (pitch_id, member_id) values (v_pitch, v_member) on conflict do nothing;
  end loop;
  update public.review_flags set resolved_at = now(), resolved_by = (select auth.uid())
    where deck_id = p_deck and resolved_at is null;
  update public.decks set status = 'parsed' where id = p_deck;
  return v_pitch;
end $$;
revoke execute on function public.save_review from public, anon;
grant execute on function public.save_review to authenticated;
