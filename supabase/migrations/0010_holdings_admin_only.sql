-- Members see the fund's results. The list an admin saves behind it is for admins, who keep access through "admins write".
drop policy "members read" on public.holdings_lists;
drop policy "members read" on public.holdings;
