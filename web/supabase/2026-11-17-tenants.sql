-- Tenants (docs/channel-onboarding-plan.md), 17 Nov 2026. Run once in the Supabase SQL editor of "Merry Farms Studio"
-- AFTER schema.sql. Safe to run again. Nothing moves: tenant #1 (Merry Frames: Merry Farms and NivaJoyNithin) keeps
-- every name as it is today; any other tenant's names live under t/<tenant>/.
--
-- Who may use what:
--   * portal admins (portal_admins): everything (the portal laptops work for every tenant)
--   * tenant #1's people (members, as today): every name that does not start with t/
--   * another tenant's people (tenant_members): only names under t/<their tenant>/
--   * anyone, signed in or not: may ADD an application (applications/<id>.json), never read one

create table if not exists public.portal_admins (
  email text primary key
);

create table if not exists public.tenant_members (
  email text not null,
  tenant text not null,
  role text not null default 'editor' check (role in ('owner', 'editor', 'viewer')),
  added_at timestamptz not null default now(),
  primary key (email, tenant)
);

-- Today's people are tenant #1's; the owner and the laptops' account become portal admins.
insert into public.portal_admins (email)
  select email from public.members on conflict do nothing;

create or replace function public.my_email() returns text
language sql stable as $$ select lower(auth.jwt() ->> 'email') $$;

create or replace function public.is_portal_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.portal_admins where lower(email) = public.my_email())
$$;

create or replace function public.in_tenant(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when t = 'merryframes' then public.is_member()
              else exists (select 1 from public.tenant_members where lower(email) = public.my_email() and tenant = t) end
$$;

create or replace function public.owns_tenant(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_portal_admin()
      or exists (select 1 from public.tenant_members where lower(email) = public.my_email() and tenant = t and role = 'owner')
$$;

-- One rule for every name in the link
create or replace function public.can_use(name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_portal_admin()
      or case when name like 't/%' then public.in_tenant(split_part(name, '/', 2))
              else public.is_member() end
$$;

alter table public.portal_admins enable row level security;
alter table public.tenant_members enable row level security;

drop policy if exists "members use kv" on public.kv;
drop policy if exists "use kv by tenant" on public.kv;
create policy "use kv by tenant" on public.kv for all
  using (public.can_use(name)) with check (public.can_use(name));

drop policy if exists "anyone may apply" on public.kv;
create policy "anyone may apply" on public.kv for insert to anon, authenticated
  with check (name like 'applications/%' and name not like '%..%');

drop policy if exists "members use link files" on storage.objects;
drop policy if exists "use link files by tenant" on storage.objects;
create policy "use link files by tenant" on storage.objects for all
  using (bucket_id = 'link' and public.can_use(name))
  with check (bucket_id = 'link' and public.can_use(name));

drop policy if exists "see portal admins" on public.portal_admins;
create policy "see portal admins" on public.portal_admins for select using (public.is_portal_admin());

drop policy if exists "see own tenants" on public.tenant_members;
create policy "see own tenants" on public.tenant_members for select
  using (lower(email) = public.my_email() or public.owns_tenant(tenant));
drop policy if exists "owners manage people" on public.tenant_members;
create policy "owners manage people" on public.tenant_members for all
  using (public.owns_tenant(tenant)) with check (public.owns_tenant(tenant));

-- tenant #1's list: portal admins may add and remove people (the app's Tenants page)
drop policy if exists "portal admins manage members" on public.members;
create policy "portal admins manage members" on public.members for all
  using (public.is_portal_admin()) with check (public.is_portal_admin());

grant insert on public.kv to anon;
grant select on public.portal_admins to authenticated;
grant select, insert, update, delete on public.tenant_members to authenticated;
grant insert, update, delete on public.members to authenticated;
grant execute on function public.my_email(), public.is_portal_admin(), public.in_tenant(text), public.owns_tenant(text),
  public.can_use(text) to authenticated;

-- Check: select public.can_use('episodes/x/edit.json'), public.can_use('t/someone/x.json'), public.is_portal_admin();

-- Usage page: the database's real size, for portal admins only (the laptop compares it with the free 500 MB).
create or replace function public.database_size() returns bigint
language sql stable security definer set search_path = public as $$
  select case when public.is_portal_admin() then pg_database_size(current_database()) end
$$;
grant execute on function public.database_size() to authenticated;
