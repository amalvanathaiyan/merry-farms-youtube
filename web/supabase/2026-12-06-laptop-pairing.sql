-- Laptop pairing codes (6 Dec 2026). Run once in the Supabase SQL editor (Merry Frames' project, reference ID
-- cwgjwbhjlxnlbhmyqlnn → SQL Editor → New query → paste → Run), AFTER 2026-12-05-independent-studios.sql. Safe to run
-- again.
--
-- Setting up a laptop no longer needs anyone's password. More → Laptops makes the laptop its own login (a hidden
-- family login, "laptop-…", with a long random password nobody sees) and a one-time pairing code that hands that
-- login to the laptop: the setup file carries the code, or the laptop asks for it. A code works once, for 60 minutes.
-- Remove a laptop's login like any family login (More → Password and sign-in); codes never used are tidied away.

create table if not exists public.laptop_pairings (
  code_hash text primary key,              -- sha-256 of the code: the code itself is never stored
  tenant text not null,
  login jsonb not null,                    -- {"email", "password"} of the laptop's own login
  made_by text,
  expires_at timestamptz not null
);
alter table public.laptop_pairings enable row level security;
-- no policies: only the two functions below touch it

-- The app (signed in, the studio's owner or a Merry Frames admin) leaves a code for a laptop login it just made
create or replace function public.create_pairing(code text, studio text, login jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not (case when studio = 'merryframes' then public.is_portal_admin() or public.is_member() else public.owns_tenant(studio) end) then
    raise exception 'only the studio''s owner can pair a laptop';
  end if;
  if length(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g')) < 8 then raise exception 'the code is too short'; end if;
  -- codes never used: their laptop login goes too
  delete from auth.users u using public.laptop_pairings p
   where p.expires_at < now() and u.email = p.login ->> 'email' and u.last_sign_in_at is null;
  delete from public.laptop_pairings where expires_at < now();
  insert into public.laptop_pairings (code_hash, tenant, login, made_by, expires_at)
  values (encode(digest(upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex'), studio, login,
          public.my_email(), now() + interval '60 minutes');
end $$;
revoke all on function public.create_pairing(text, text, jsonb) from public, anon;
grant execute on function public.create_pairing(text, text, jsonb) to authenticated;

-- The laptop (not signed in yet) trades the code for its login, once
create or replace function public.redeem_pairing(code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  h text := encode(digest(upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex');
  got jsonb;
begin
  delete from public.laptop_pairings where code_hash = h and expires_at > now()
  returning jsonb_build_object('tenant', tenant) || login into got;
  return got;  -- null: wrong, used or expired
end $$;
revoke all on function public.redeem_pairing(text) from public;
grant execute on function public.redeem_pairing(text) to anon, authenticated;

-- Check: More → Laptops → Download the setup file shows a code like ABCD-EFGH; run the file on the laptop.
