-- A member's LinkedIn profile, for the logo in the directory. Only a profile address is accepted, so the link can't lead anywhere else.
alter table public.members add column linkedin text check (linkedin ~ '^https://www\.linkedin\.com/in/[A-Za-z0-9%_-]{2,150}$');

drop function public.save_member_details(uuid, int, text, text, text);
create function public.save_member_details(p_member uuid, p_class_year int, p_major text, p_workplace text, p_when text, p_linkedin text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_admin boolean := public.is_admin();
begin
  if not v_admin and not exists (select 1 from public.profiles where id = (select auth.uid()) and member_id = p_member) then
    raise exception 'not yours' using errcode = '42501';
  end if;
  update public.members set class_year = p_class_year, major = nullif(btrim(p_major), ''), workplace = nullif(btrim(p_workplace), ''),
    work_when = case when nullif(btrim(p_workplace), '') is null then null else nullif(btrim(p_when), '') end,
    linkedin = nullif(btrim(p_linkedin), ''),
    details_source = case when v_admin then 'admin' else 'self' end
  where id = p_member;
  if not found then raise exception 'no such name' using errcode = 'P0001'; end if;
end $$;
revoke execute on function public.save_member_details from public, anon;
grant execute on function public.save_member_details to authenticated;
notify pgrst, 'reload schema';
