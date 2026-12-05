-- Independent studios (5 Dec 2026). Run once in the Supabase SQL editor (Merry Frames' project → SQL Editor → New
-- query → paste → Run), AFTER 2026-11-19-sign-up.sql. Safe to run again.
--
-- 1. Approving new sign-ups automatically: when signup-policy.json (top of the link, written by the portal's admins
--    on the Tenants page) says {"auto_approve": true}, a new studio starts as a trial at once instead of waiting for
--    a review. Without that file, nothing changes: new studios wait for the portal's review, as before.
-- 2. What the portal decides for a studio can no longer be changed by the studio itself: its status and plan
--    (studio.json), the art Merry Frames gave it (art-given.json, given-art/…) and Merry Frames' YouTube client
--    (youtube-access.json, google-client.json). Before, a studio's owner could edit its own studio.json (and so its
--    plan's limits). Only the portal's admins (and the portal's laptops, which sign in as one) may write them.

create or replace function public.create_my_studio(studio_name text) returns text
language plpgsql security definer set search_path = public as $$
declare
  e text := public.my_email();
  nm text := trim(coalesce(studio_name, ''));
  stem text;
  id text;
  n int := 1;
  free jsonb;
  start_as text;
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

  -- a trial at once when the portal approves sign-ups automatically (Tenants page), else under review
  select case when coalesce((data ->> 'auto_approve')::boolean, false) then 'trial' else 'review' end into start_as
    from public.kv where name = 'signup-policy.json';
  start_as := coalesce(start_as, 'review');

  insert into public.tenant_members (email, tenant, role) values (e, id, 'owner');
  insert into public.kv (name, data) values
    ('t/' || id || '/studio.json', jsonb_build_object('tenant', id, 'name', nm, 'status', start_as, 'plan', free)),
    ('t/' || id || '/channels.json', '{"channels": []}'::jsonb),
    ('signups/' || id || '.json', jsonb_build_object('id', id, 'name', nm, 'owner', e, 'created', now(), 'status', start_as))
  on conflict (name) do nothing;
  return id;
end $$;

revoke all on function public.create_my_studio(text) from public, anon;
grant execute on function public.create_my_studio(text) to authenticated;

-- Writing: the portal's admins anything; a studio's owners and editors their own space, except what the portal decides
create or replace function public.can_write(name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_portal_admin()
      or case when name like 't/%' then
                split_part(name, '/', 3) not in ('studio.json', 'art-given.json', 'youtube-access.json', 'google-client.json')
            and split_part(name, '/', 3) <> 'given-art'
            and exists (select 1 from public.tenant_members
                         where lower(email) = public.my_email() and tenant = split_part(name, '/', 2)
                           and role in ('owner', 'editor'))
              else public.is_member() end
$$;
grant execute on function public.can_write(text) to authenticated;

-- Check: on the Tenants page switch on "Approve new sign-ups automatically", then make a test studio on the sign-up
-- page: it opens straight away (no "waiting for review"), and its More → Account shows the Free plan.
