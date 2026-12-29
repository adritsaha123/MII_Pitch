-- Member uploads. Every write goes through server code holding the service role; members get no new write access.
alter table public.pitches drop constraint pitches_date_source_check,
  add constraint pitches_date_source_check check (date_source in ('cover', 'file', 'admin', 'uploader'));
alter table public.decks add column grade text check (grade in ('A', 'B', 'C', 'D', 'F')),
  add column pitch_kind public.pitch_kind not null default 'team';
grant select (grade, pitch_kind) on public.decks to authenticated;

-- One row per upload attempt. It ties a file to the person who sent it and enforces the limits.
create table public.upload_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (length(name) between 1 and 140),
  bytes bigint not null check (bytes between 1 and 52428800),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  swept_at timestamptz
);
create index on public.upload_tickets (user_id, created_at);
alter table public.upload_tickets enable row level security;
revoke all on public.upload_tickets from anon, authenticated;
grant all on public.upload_tickets to service_role;

-- 20 files a day each, and the free 1 GB of storage is never filled.
create function public.start_upload(p_user uuid, p_name text, p_bytes bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_used bigint;
begin
  perform pg_advisory_xact_lock(hashtext('mii-upload'));
  if (select count(*) from public.upload_tickets where user_id = p_user and created_at > now() - interval '1 day') >= 20 then
    raise exception 'daily limit' using errcode = 'P0001';
  end if;
  select coalesce(sum((metadata->>'size')::bigint), 0) into v_used from storage.objects where bucket_id = 'decks';
  select v_used + coalesce(sum(bytes), 0) into v_used from public.upload_tickets where claimed_at is null and created_at > now() - interval '3 hours';
  if v_used + p_bytes > 950000000 then raise exception 'storage full' using errcode = 'P0001'; end if;
  insert into public.upload_tickets (user_id, name, bytes) values (p_user, p_name, p_bytes) returning id into v_id;
  return v_id;
end $$;

-- Records one graded deck. An approved deck becomes a pitch at once; any other waits for an admin.
create function public.finish_upload(p_ticket uuid, p_sha256 text, p_path text, p_extraction jsonb, p_grade text, p_passed boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t public.upload_tickets; v_deck uuid; v_pitch uuid; v_member uuid; v_name text; v_twin record;
  v_flags jsonb := p_extraction->'flags'; v_pass boolean := p_passed;
  v_kind public.pitch_kind := case when (p_extraction->>'freshman')::boolean then 'freshman' else 'team' end;
begin
  perform pg_advisory_xact_lock(hashtext('mii-upload'));
  select * into t from public.upload_tickets where id = p_ticket and claimed_at is not null and swept_at is null for update;
  if not found then raise exception 'Upload not found'; end if;
  select id, pitch_id into v_twin from public.decks where sha256 = p_sha256;
  if found then return jsonb_build_object('duplicate', true, 'pitch', v_twin.pitch_id); end if;

  if v_pass then
    select ticker, pitched_on into v_twin from public.pitches
      where split_part(ticker, '.', 1) = split_part(p_extraction->>'ticker', '.', 1)
        and (pitched_on is null or abs(pitched_on - (p_extraction->>'pitchedOn')::date) <= 60) limit 1;
    if found then
      v_pass := false;
      v_flags := v_flags || jsonb_build_array(jsonb_build_object('field', 'version', 'reason',
        v_twin.ticker || ' is already in the record' || coalesce(', pitched on ' || v_twin.pitched_on, '') || ', so this may be another version'));
    end if;
  end if;

  if v_pass then
    insert into public.pitches (ticker, exchange, direction, kind, pitched_on, date_source, horizon_min_months, horizon_months, horizon_assumed)
    values (p_extraction->>'ticker', p_extraction->>'exchange', (p_extraction->>'direction')::public.direction, v_kind,
      (p_extraction->>'pitchedOn')::date, p_extraction->>'dateSource', (p_extraction->>'horizonMinMonths')::numeric,
      (p_extraction->>'horizonMonths')::numeric, (p_extraction->>'horizonAssumed')::boolean)
    returning id into v_pitch;
    for v_name in select jsonb_array_elements_text(p_extraction->'presenters') loop
      insert into public.members (full_name) values (v_name) on conflict (name_key) do nothing;
      select id into v_member from public.members where name_key = lower(regexp_replace(v_name, '[^[:alnum:]]+', '', 'g'));
      insert into public.pitch_presenters (pitch_id, member_id) values (v_pitch, v_member) on conflict do nothing;
    end loop;
  end if;

  insert into public.decks (sha256, storage_path, original_name, pitch_id, kind, status, extraction, uploaded_by, grade, pitch_kind)
  values (p_sha256, p_path, t.name, v_pitch, case when v_pass then 'final' else 'other' end::public.deck_kind,
    case when v_pass then 'parsed' else 'needs_review' end::public.deck_status, p_extraction, t.user_id, p_grade, v_kind)
  returning id into v_deck;
  if not v_pass then
    insert into public.review_flags (deck_id, field, reason)
    select v_deck, f->>'field', min(f->>'reason') from jsonb_array_elements(v_flags) f group by f->>'field';
  end if;
  return jsonb_build_object('pitch', v_pitch, 'reasons', case when v_pass then '[]'::jsonb
    else (select jsonb_agg(reason order by field) from public.review_flags where deck_id = v_deck) end);
end $$;
revoke execute on function public.start_upload, public.finish_upload from public, anon, authenticated;
grant execute on function public.start_upload, public.finish_upload to service_role;

-- As before, but a held upload keeps its freshman or team label when it is approved.
create or replace function public.save_review(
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
    insert into public.pitches (ticker, kind) select p_ticker, pitch_kind from public.decks where id = p_deck returning id into v_pitch;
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
