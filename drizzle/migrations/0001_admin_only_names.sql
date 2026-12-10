drop function public.admin_anonymous_entries(int);
create or replace function public.admin_list_users()
returns table (display_name text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.has_role(auth.uid(), 'admin') and public.is_aal2()) then
    raise exception 'not allowed';
  end if;
  return query select p.display_name, p.created_at from public.profiles p order by p.display_name;
end $$;
revoke execute on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated, service_role;