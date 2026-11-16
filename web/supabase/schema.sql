-- Merry Farms Studio: the "supabase" link (docs/app-plan.md, option A). Run in the SQL editor of the Supabase
-- project "Merry Farms Studio" (separate from Farm For You). Steps: docs/setup-supabase.md. Safe to run again.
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

-- The project has "Automatically expose new tables" off, so signed-in users get access only here (and the rules
-- above still decide which rows: members only). Nobody signed out gets anything.
revoke all on public.kv, public.members from anon;
grant select, insert, update, delete on public.kv to authenticated;
grant select on public.members to authenticated;
grant execute on function public.is_member() to authenticated;

-- live updates in the app
do $$ begin
  alter publication supabase_realtime add table public.kv;
exception when duplicate_object then null;
end $$;

-- files
insert into storage.buckets (id, name, public) values ('link', 'link', false) on conflict (id) do nothing;

drop policy if exists "members use link files" on storage.objects;
create policy "members use link files" on storage.objects for all
  using (bucket_id = 'link' and public.is_member())
  with check (bucket_id = 'link' and public.is_member());

-- Who may sign in: run separately with the real addresses (kept out of git), see docs/setup-supabase.md step 3.
