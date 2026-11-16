-- Merry Farms video app: the "supabase" link (docs/app-plan.md, option A). Run once in the Supabase SQL editor of
-- a NEW free project (separate from Farm For You).
--
-- One table mirrors the link's names (laptops/<name>.json, episodes/<id>/edit.json …): JSON in `data`;
-- for files (videos, pictures, text) the row says {"file": true, "size": …} and the bytes are in Storage, bucket
-- "link", under the same name. Only people listed in `members` can read or write anything.

create table if not exists public.members (
  email text primary key,
  name text
);

create table if not exists public.kv (
  name text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where lower(email) = lower(auth.jwt() ->> 'email'))
$$;

alter table public.members enable row level security;
alter table public.kv enable row level security;

drop policy if exists "members read members" on public.members;
create policy "members read members" on public.members for select using (public.is_member());

drop policy if exists "members use kv" on public.kv;
create policy "members use kv" on public.kv for all using (public.is_member()) with check (public.is_member());

-- live updates in the app
alter publication supabase_realtime add table public.kv;

-- files
insert into storage.buckets (id, name, public) values ('link', 'link', false) on conflict (id) do nothing;

drop policy if exists "members use link files" on storage.objects;
create policy "members use link files" on storage.objects for all
  using (bucket_id = 'link' and public.is_member())
  with check (bucket_id = 'link' and public.is_member());

-- Who may sign in (the owner, Joy, Nithin) and the laptops' worker account. Replace with the real addresses:
-- insert into public.members (email, name) values ('owner@example.com', 'Owner'), ('joy@example.com', 'Joy'),
--   ('nithin@example.com', 'Nithin'), ('worker@example.com', 'Laptop worker');
