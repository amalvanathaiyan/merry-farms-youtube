# Onboarding new channels: the tenant model (plan, 17 Nov 2026)

Merry Frames Studio follows Farm For You's model (`../MerryFarms/docs/platform-plan.md`, modelled on Hotelier-4U):
**every customer is a tenant, everything they own carries the tenant's id, a second lock in the database keeps
tenants apart, and new tenants come in through an application that the platform reviews.**

| Farm For You | Merry Frames Studio |
|---|---|
| Platform (FFY team, super admin) | **The portal**: Merry Frames Studio, run by the owner |
| Tenant = a farm, `tenantId` on every table | **Tenant = a studio**: a family or creator with one or more YouTube channels |
| Tenant #1: Merry Farms (the owner's farm) | **Tenant #1: Merry Frames (portal-owned)**, with **Merry Farms** and **NivaJoyNithin** |
| `tenantDb(tenantId)` + RLS | Link names under `t/<tenant>/…` + a Supabase policy per tenant |
| Farm application → review → approval | **Channel application → review → approval** |
| Plans made of modules, limits, add-ons | Plans: videos a month, channels, storage, Claude use, publishing |
| Support mode, audit log | Same: the portal can open a tenant's studio, and every look and change is logged |

## 1. Tenants, people and channels

- **Tenant (studio):** id (slug, e.g. `merryframes`, `ravi-kitchen`), Tamil and English name, status (trial, active,
  paused, ended), plan, limits, created, owner.
- **People:** each person belongs to one or more tenants with a role:
  - **owner**: everything, including billing, channels and people
  - **editor**: clips, videos, editing, uploading
  - **viewer**: watch and comment only
  - Plus **portal admins**, who see every tenant (support mode, logged).
- **Channels** belong to one tenant: today's `channels.json` becomes the tenant's own list. Merry Farms and
  NivaJoyNithin move under tenant #1, marked **portal-owned**: they are the showcase channels, never billed, never
  limited.
- **Sign-in** (the Farm For You way, already on the to-do list): owner email or username + password, family members
  added by the owner, forgot password. After sign-in, a person with several tenants picks one; the app remembers it.

## 2. Two ways a channel joins

1. **The portal adds it** (as today): More → Channels → Add, already approved, inside tenant #1 or a new tenant.
2. **A family or creator applies** (a public "Make your channel with us" page, Tamil first):
   - owner's name, mobile and email
   - channel name, handle or link, language, what it is about (farm, family, cooking, travel …)
   - the Google account that owns the channel (it must sign in later to connect)
   - a sample: 2–3 clips or an existing video link
   - which plan; accepting the **creator agreement** and the **content policy** (own footage only, music only
     from free libraries, no harm to animals or children, no misleading claims, YouTube's rules)

## 3. Review by the portal

- Statuses, as in Farm For You: *applied → under review → more details needed → approved / rejected / on hold*.
- **Review checklist** (recorded with the reviewer and notes):
  - the mobile and email are confirmed
  - **channel ownership**: the applicant connects the channel (Channels → Connect). The laptop checks that the
    channel YouTube returns is the one applied for. This is the proof; no screenshots needed.
  - the sample passes the content check (`tools/review.py`, and Claude when available)
  - a short call, if the portal wants one
- **While under review:** the studio exists, so clips can be added and drafts made, but **nothing can be published**.
- **On approval:** the plan's trial starts, a welcome message and a setup checklist are sent, publishing is
  switched on.
- **On rejection:** the reason is recorded and the applicant told politely; their clips are deleted after a set time.

## 4. Keeping tenants apart (the technical part)

- **Link names:** everything a tenant owns moves under `t/<tenant>/`, for example `t/merryframes/episodes/…`,
  `t/merryframes/clips.json`, `t/merryframes/channels.json`, `t/merryframes/music/…`. Platform files stay at the
  top: `tenants.json`, `applications/`, `laptops/`.
- **Supabase** (`web/supabase/schema.sql`):
  - `members` gains `tenant` and `role`, plus a `portal_admins` list.
  - The `kv` table and the "link" storage get one policy: a person may use a name under `t/<tenant>/` only if they are
    a member of that tenant; portal admins may use all.
  - This is the database's own lock, like Farm For You's RLS, so a mistake in the app cannot show one family's
    videos to another.
- **In the app:** `useLink()` becomes tenant-aware: every read and write is prefixed with the chosen tenant, the same
  idea as `tenantDb(tenantId)`. Screens do not change.
- **Laptops (workers):**
  - each laptop belongs to the portal (works for every tenant) or to one tenant (works only for that tenant)
  - jobs carry the tenant; a laptop only takes jobs it may do (the "for one laptop" field added today is the start)
- **Clips:**
  - each tenant has its own Drive folder: `Merry-Frames-Clips/<tenant>/<day>/` on the portal's Drive, or the tenant's
    own Google Drive (connected like a channel)
  - Add clips uploads into the tenant's folder
- **YouTube access** is kept per channel on the laptops, as now, so it is naturally per tenant.
- **Claude:** usage is counted per tenant. A tenant uses the portal's subscription only if its plan includes it.
  Otherwise it uses the manual way, or its own Claude Code on its own laptop.

## 5. Plans and limits (set by the portal, nothing fixed in code)

- **Plan:** name, monthly price, trial days, and limits: videos a month, channels, clip storage, preview storage,
  Claude requests, publishing on/off. Public or private (made for one tenant).
- **Usage** is shown to the tenant (Storage and Claude pages already count it) and to the portal.
- **Free first:** to start, everything can be one free plan with limits; prices later, the Farm For You way.

## 6. Portal admin (later)

- tenants (profile, plan, channels, people, usage, support mode)
- applications inbox with the checklist
- laptops and their tenants
- the audit log
- announcements to tenants

## Built (17 Nov 2026), waiting only for the SQL

- **Laptop (worker 1.0):** serves tenant #1 and every tenant in review, trial or active whose videos are made on the
  portal's laptops. Each tenant has its own space (`t/<tenant>/`), clips folder
  (`Merry-Farms-Clips/_tenants/<tenant>/<day>/`), working folder, channel list, storage count and laptop status.
  Limits from the tenant's `studio.json`:
  - Claude only if the plan includes it (otherwise the manual way)
  - no publishing while under review, paused or ended
- **App:**
  - the chosen studio in a header switcher, for people with several
  - every page works inside the chosen studio
  - `/apply`: the public application, no sign-in
  - More → **Tenants** (portal admins):
    - applications with the review checklist and statuses; approve makes the tenant, its channel and its owners
    - tenants' status, plan, laptops, people and roles, and **Open** (support, logged)
    - adding a tenant by hand
    - plans and limits
    - the audit log
  - New video stops at the plan's videos a month.
- **Database:** `web/supabase/2026-11-17-tenants.sql`, run once by the owner. Until then everything works as before for
  tenant #1; adding people to other tenants waits for it.
- Tested on a local test link: a second tenant's scan and build stay in its own space; apply → approve → open the
  new studio in the app; pages fit at 360 px in English and Tamil.

## 7. Order of work

1. **Sign-in the Farm For You way** with roles (already on the to-do list): it is the base for everything else.
2. **Tenant prefix and database policy**: move today's data under `t/merryframes/` with a one-off script, run once
   with the worker paused. Merry Farms and NivaJoyNithin become tenant #1's portal-owned channels. Nothing changes on
   screen.
3. **Per-tenant clip folders and laptop scoping.**
4. **Portal adds a tenant** (way 1): create the tenant, invite its owner, add its channel.
5. **Application page and review** (way 2), with the ownership check through Connect.
6. **Plans and limits**, then the portal admin screens.

Steps 1–4 make it possible to onboard a second channel family by hand; 5–6 make it self-service.

## Decisions for the owner

- Will onboarded tenants' videos be made on **the portal's laptops** (their clips on the portal's Drive), on **their
  own laptops**, or either? Recommended: either, with the portal's laptops as the default.
- Is it **free to start** (one free plan with limits) or paid from the start? Recommended: free with limits, prices
  later.
- Does a tenant share the portal's Claude subscription? Recommended: no, by default; per plan if wanted.
