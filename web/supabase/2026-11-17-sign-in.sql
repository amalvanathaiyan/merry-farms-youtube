-- Sign-in the Farm For You way (17 Nov 2026). Run once in the Supabase SQL editor AFTER 2026-11-17-tenants.sql.
-- Safe to run again. Also, once: Authentication → Sign In / Providers → Email → switch OFF "Confirm email"
-- (family logins have no real mailbox to confirm; nobody without a membership can see anything anyway).
--
--   * owners and portal admins: email OR username + password; "Forgot password" emails a link
--   * family members: Family ID + password on one studio, made and reset by the studio's owner (no email, no code).
--     Their hidden login is <familyid>.<studio>@family.merryframes.internal; they never see it.
-- The app never holds Supabase's secret key: what needs more rights is done by the functions below, which check who
-- is asking first.

create extension if not exists pgcrypto with schema extensions;

-- usernames: a second way for an owner to sign in
create table if not exists public.usernames (
  username text primary key check (username ~ '^[a-z][a-z0-9._-]{2,29}$'),
  email text not null unique
);
alter table public.usernames enable row level security;
drop policy if exists "own username" on public.usernames;
create policy "own username" on public.usernames for all
  using (lower(email) = public.my_email()) with check (lower(email) = public.my_email());
grant select, insert, update, delete on public.usernames to authenticated;

-- the sign-in box: a username becomes its email (an email or a Family ID never comes here)
create or replace function public.username_email(u text) returns text
language sql stable security definer set search_path = public as $$
  select email from public.usernames where username = lower(trim(u))
$$;
grant execute on function public.username_email(text) to anon, authenticated;

-- family logins
create or replace function public.family_email(code text, studio text) returns text
language sql immutable as $$ select lower(trim(code)) || '.' || lower(trim(studio)) || '@family.merryframes.internal' $$;

create or replace function public.is_family_email(e text) returns boolean
language sql immutable as $$ select lower(e) like '%@family.merryframes.internal' $$;

-- After the app has made the login (sign-up with the hidden email), the owner calls this: it confirms the login and
-- adds the person to the studio with their role.
create or replace function public.add_family_member(code text, studio text, member_role text, display_name text)
returns text language plpgsql security definer set search_path = public, auth as $$
declare e text := public.family_email(code, studio);
begin
  if not (case when studio = 'merryframes' then public.is_portal_admin() else public.owns_tenant(studio) end) then
    raise exception 'only the studio''s owner can add family members';
  end if;
  if lower(trim(code)) !~ '^[a-z][a-z0-9_-]{1,19}$' then raise exception 'a Family ID is 2-20 letters or digits'; end if;
  if member_role not in ('owner', 'editor', 'viewer') then raise exception 'unknown role'; end if;
  update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()),
         raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('name', display_name, 'family_id', lower(code), 'studio', studio)
   where email = e;
  if not found then raise exception 'the login was not made'; end if;
  if studio = 'merryframes' then
    insert into public.members (email, name) values (e, display_name) on conflict (email) do update set name = excluded.name;
  else
    insert into public.tenant_members (email, tenant, role) values (e, studio, member_role)
      on conflict (email, tenant) do update set role = excluded.role;
  end if;
  return e;
end $$;

-- The owner gives a family member a new password (they forgot it); never for real email logins.
create or replace function public.set_family_password(code text, studio text, new_password text)
returns void language plpgsql security definer set search_path = public, auth, extensions as $$
declare e text := public.family_email(code, studio);
begin
  if not (case when studio = 'merryframes' then public.is_portal_admin() else public.owns_tenant(studio) end) then
    raise exception 'only the studio''s owner can do this';
  end if;
  if length(new_password) < 8 then raise exception 'passwords are at least 8 characters'; end if;
  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')), updated_at = now()
   where email = e;
  if not found then raise exception 'no such family member'; end if;
end $$;

-- The owner removes a family member: the membership and the hidden login go.
create or replace function public.remove_family_member(code text, studio text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare e text := public.family_email(code, studio);
begin
  if not (case when studio = 'merryframes' then public.is_portal_admin() else public.owns_tenant(studio) end) then
    raise exception 'only the studio''s owner can do this';
  end if;
  delete from public.members where email = e;
  delete from public.tenant_members where email = e;
  delete from auth.users where email = e and public.is_family_email(email);
end $$;

-- The studio's family members, for its owner
create or replace function public.family_members(studio text)
returns table (family_id text, name text, role text, last_sign_in timestamptz)
language sql stable security definer set search_path = public, auth as $$
  select split_part(u.email, '.', 1), coalesce(u.raw_user_meta_data ->> 'name', ''),
         coalesce(tm.role, case when m.email is not null then 'editor' end), u.last_sign_in_at
    from auth.users u
    left join public.tenant_members tm on tm.email = u.email and tm.tenant = studio
    left join public.members m on m.email = u.email and studio = 'merryframes'
   where u.email like '%.' || studio || '@family.merryframes.internal'
     and (case when studio = 'merryframes' then public.is_portal_admin() else public.owns_tenant(studio) end)
$$;

grant execute on function public.family_email(text, text), public.add_family_member(text, text, text, text),
  public.set_family_password(text, text, text), public.remove_family_member(text, text), public.family_members(text)
  to authenticated;
grant execute on function public.family_email(text, text) to anon;

-- Viewers watch only: reading follows can_use (2026-11-17-tenants.sql); changing needs owner or editor.
create or replace function public.can_write(name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_portal_admin()
      or case when name like 't/%' then exists (select 1 from public.tenant_members
                                                 where lower(email) = public.my_email() and tenant = split_part(name, '/', 2)
                                                   and role in ('owner', 'editor'))
              else public.is_member() end
$$;
grant execute on function public.can_write(text) to authenticated;

drop policy if exists "use kv by tenant" on public.kv;
drop policy if exists "read kv by tenant" on public.kv;
drop policy if exists "add kv by tenant" on public.kv;
drop policy if exists "change kv by tenant" on public.kv;
drop policy if exists "remove kv by tenant" on public.kv;
create policy "read kv by tenant" on public.kv for select using (public.can_use(name));
create policy "add kv by tenant" on public.kv for insert with check (public.can_write(name));
create policy "change kv by tenant" on public.kv for update using (public.can_write(name)) with check (public.can_write(name));
create policy "remove kv by tenant" on public.kv for delete using (public.can_write(name));

drop policy if exists "use link files by tenant" on storage.objects;
drop policy if exists "read link files by tenant" on storage.objects;
drop policy if exists "add link files by tenant" on storage.objects;
drop policy if exists "change link files by tenant" on storage.objects;
drop policy if exists "remove link files by tenant" on storage.objects;
create policy "read link files by tenant" on storage.objects for select using (bucket_id = 'link' and public.can_use(name));
create policy "add link files by tenant" on storage.objects for insert with check (bucket_id = 'link' and public.can_write(name));
create policy "change link files by tenant" on storage.objects for update
  using (bucket_id = 'link' and public.can_write(name)) with check (bucket_id = 'link' and public.can_write(name));
create policy "remove link files by tenant" on storage.objects for delete using (bucket_id = 'link' and public.can_write(name));
