-- What a member studied and where they went, for the directory. `work_when` says when that was true, since most of it is dated.
alter table public.members
  add column class_year smallint check (class_year between 1998 and 2040),
  add column major text check (length(major) between 1 and 80),
  add column workplace text check (length(workplace) between 1 and 80),
  add column work_when text check (length(work_when) between 1 and 40),
  add column details_source text check (details_source in ('club', 'self', 'admin'));

-- People edit the name they are linked to; admins edit anyone.
create function public.save_member_details(p_member uuid, p_class_year int, p_major text, p_workplace text, p_when text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_admin boolean := public.is_admin();
begin
  if not v_admin and not exists (select 1 from public.profiles where id = (select auth.uid()) and member_id = p_member) then
    raise exception 'not yours' using errcode = '42501';
  end if;
  update public.members set class_year = p_class_year, major = nullif(btrim(p_major), ''), workplace = nullif(btrim(p_workplace), ''),
    work_when = case when nullif(btrim(p_workplace), '') is null then null else nullif(btrim(p_when), '') end,
    details_source = case when v_admin then 'admin' else 'self' end
  where id = p_member;
  if not found then raise exception 'no such name' using errcode = 'P0001'; end if;
end $$;
revoke execute on function public.save_member_details from public, anon;
grant execute on function public.save_member_details to authenticated;
notify pgrst, 'reload schema';
