-- Sign up (19 Nov 2026): anyone can make a login on the sign-in screen and get their own studio (tenant) straight
-- away, on the Free plan, UNDER REVIEW: they sign in, add clips and connect their channel, but the laptops make,
-- edit and upload videos only after the portal approves the studio on the Tenants page (status review → trial). Run once in the Supabase SQL editor AFTER 2026-11-17-sign-in.sql. Safe to run
-- again. Also check once: Authentication → Sign In / Providers → "Allow new users to sign up" is ON (and "Confirm
-- email" stays OFF, as for the family logins).
--
-- A new login sees nothing until it has a studio (can_use, 2026-11-17-tenants.sql). This function is the only way a
-- signed-up person gets one: it makes them the owner of ONE new studio, writes what that studio may see about itself
-- (t/<id>/studio.json: status and plan) and an empty channel list, and leaves a note for the portal
-- (signups/<id>.json, which only the portal can read). The portal's laptops then work for it like any served tenant;
-- the portal can pause it, change its plan or end it on the Tenants page.

create or replace function public.create_my_studio(studio_name text) returns text
language plpgsql security definer set search_path = public as $$
declare
  e text := public.my_email();
  nm text := trim(coalesce(studio_name, ''));
  stem text;
  id text;
  n int := 1;
  free jsonb;
begin
  if e is null or e = '' then raise exception 'sign in first'; end if;
  if public.is_family_email(e) then raise exception 'a family login cannot make a studio'; end if;
  if length(nm) < 2 or length(nm) > 60 then raise exception 'a studio name is 2-60 characters'; end if;

  -- one studio per login: asking again gives back the one already made
  select tenant into id from public.tenant_members where lower(email) = e and role = 'owner' order by added_at limit 1;
  if id is not null then return id; end if;

  stem := left(trim(both '-' from regexp_replace(lower(nm), '[^a-z0-9]+', '-', 'g')), 30);
  if stem = '' then stem := 'studio'; end if;
  id := stem;
  while id in ('merryframes', 'studio-new') or exists (select 1 from public.tenant_members where tenant = id)
        or exists (select 1 from public.kv where name = 't/' || id || '/studio.json' or name = 'signups/' || id || '.json') loop
    n := n + 1;
    id := stem || '-' || n;
  end loop;

  -- the Free plan as the portal has set it (tenants.json), else the built-in one
  select p into free
    from public.kv k, jsonb_array_elements(coalesce(k.data -> 'plans', '[]'::jsonb)) p
   where k.name = 'tenants.json' and p ->> 'id' = 'free' limit 1;
  free := coalesce(free, '{"id": "free", "name": "Free", "videos_month": 8, "channels": 1, "storage_gb": 5, "claude": false}'::jsonb);

  insert into public.tenant_members (email, tenant, role) values (e, id, 'owner');
  insert into public.kv (name, data) values
    ('t/' || id || '/studio.json', jsonb_build_object('tenant', id, 'name', nm, 'status', 'review', 'plan', free)),
    ('t/' || id || '/channels.json', '{"channels": []}'::jsonb),
    ('signups/' || id || '.json', jsonb_build_object('id', id, 'name', nm, 'owner', e, 'created', now()))
  on conflict (name) do nothing;
  return id;
end $$;

revoke all on function public.create_my_studio(text) from public, anon;
grant execute on function public.create_my_studio(text) to authenticated;

-- Check (signed in as a test login in the app, not here): More → Account shows "Your plan: Free".
