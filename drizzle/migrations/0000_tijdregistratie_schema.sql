create type public.app_role as enum ('admin','user');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  anon_code serial unique,
  bike_km_one_way numeric not null default 0,
  bike_rate numeric not null default 0.37,
  leave_days numeric not null default 44,
  recup_days numeric not null default 12,
  daily_minutes int not null default 480,
  carry_over_minutes int not null default 0,
  created_at timestamptz not null default now()
);

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  time_in time,
  time_out time,
  type text not null default '',
  comment text not null default '',
  bike boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  unique (user_id, role)
);

grant select, insert, update, delete on public.profiles, public.entries to authenticated;
grant select on public.user_roles to authenticated;
grant all on public.profiles, public.entries, public.user_roles to service_role;
grant usage on sequence public.profiles_anon_code_seq to authenticated, service_role;

alter table public.profiles enable row level security;
alter table public.entries enable row level security;
alter table public.user_roles enable row level security;

create or replace function public.is_aal2() returns boolean language sql stable as $$
  select coalesce((auth.jwt()->>'aal') = 'aal2', false)
$$;

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "own profile read" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "own profile update" on public.profiles for update to authenticated using (id = (select auth.uid()) and (select public.is_aal2())) with check (id = (select auth.uid()));

create policy "own entries read" on public.entries for select to authenticated using (user_id = (select auth.uid()) and (select public.is_aal2()));
create policy "own entries insert" on public.entries for insert to authenticated with check (user_id = (select auth.uid()) and (select public.is_aal2()));
create policy "own entries update" on public.entries for update to authenticated using (user_id = (select auth.uid()) and (select public.is_aal2())) with check (user_id = (select auth.uid()));
create policy "own entries delete" on public.entries for delete to authenticated using (user_id = (select auth.uid()) and (select public.is_aal2()));

create policy "own roles read" on public.user_roles for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'display_name', ''));
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  if (select count(*) from public.user_roles where role = 'admin') = 0 then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.admin_anonymous_entries(_year int)
returns table (anon_code int, date date, time_in time, time_out time, type text, bike boolean, bike_km_one_way numeric, bike_rate numeric, leave_days numeric, recup_days numeric, daily_minutes int, carry_over_minutes int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.has_role(auth.uid(), 'admin') and public.is_aal2()) then
    raise exception 'not allowed';
  end if;
  return query
    select p.anon_code, e.date, e.time_in, e.time_out, e.type, e.bike, p.bike_km_one_way, p.bike_rate, p.leave_days, p.recup_days, p.daily_minutes, p.carry_over_minutes
    from public.profiles p left join public.entries e on e.user_id = p.id and extract(year from e.date) = _year
    order by p.anon_code, e.date;
end $$;
revoke execute on function public.admin_anonymous_entries(int) from public, anon;
grant execute on function public.admin_anonymous_entries(int) to authenticated, service_role;