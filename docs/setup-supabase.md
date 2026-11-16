# Setup: Supabase for Merry Farms Studio

The app on phones (Vercel) and the laptop workers share their files through a free Supabase project named
**Merry Farms Studio**, separate from Farm For You (docs/app-plan.md, option A). About 20 minutes, once.
Nothing here costs money. Addresses, passwords and keys stay out of git.

## 1. Create the project

1. Go to https://supabase.com/dashboard and sign in (the account you use for Farm For You is fine).
2. **New project**:
   - Organization: your usual one. (A free organization can have **2 active projects**: Farm For You + this one.)
   - Name: **Merry Farms Studio**
   - Database password: **Generate a password**, save it in your password manager (not needed day to day).
   - Region: **Need a specific region?** → **South Asia (Mumbai)** (not Auto).
   - GitHub: skip. Security: **Enable Data API** on; **Automatically expose new tables** off (the schema grants
     access itself); **Enable automatic RLS** on.
   - Plan: Free.
3. **Create new project**, wait about 2 minutes until it is ready.

## 2. Make the tables and storage

1. Left menu → **SQL Editor** → **New query**.
2. Open `web/supabase/schema.sql` from this repo, copy all of it, paste, **Run**. It should say "Success. No rows
   returned". (Safe to run again later.)
3. Check: **Table Editor** shows `kv` and `members`; **Storage** shows a bucket `link` (Private).

## 3. Say who may sign in

In **SQL Editor** → **New query**, with the real addresses:

```sql
insert into public.members (email, name) values
  ('<owner's Google address>', 'Owner'),
  ('<Joy's Google address>', 'Joy'),
  ('<Nithin's Google address>', 'Nithin'),
  ('<Merry Farms Gmail address, with +worker before the @>', 'Laptop worker');
```

The last one is the laptops' own login (step 6). Gmail delivers `name+worker@gmail.com` to `name@gmail.com`, so no
new mailbox is needed. Anyone not in this list can open the app but sees nothing and can change nothing.

## 4. Google sign-in

**4a. In Google Cloud** (the Merry Farms account's project, the same one that will upload to YouTube):

1. https://console.cloud.google.com → pick the Merry Farms project → **APIs & Services** → **OAuth consent screen**
   (now called **Google Auth Platform** → **Branding**).
   - App name: **Merry Farms Studio**; support email: the Merry Farms address; Audience: **External**; save.
2. **Clients** (or **Credentials**) → **Create client** → type **Web application**, name **Merry Farms Studio**.
   - Authorized redirect URIs: `https://<project-ref>.supabase.co/auth/v1/callback`
     (Supabase shows this exact address in step 4b; copy it from there).
   - **Create**, then copy the **Client ID** and **Client secret**.
3. **Audience**: while the app is in "Testing", add the owner's, Joy's and Nithin's addresses as **Test users**
   (or press **Publish app**: sign-in only asks for name and email, so Google does not need to review it).

**4b. In Supabase:**

1. **Authentication** → **Sign In / Providers** → **Google** → turn on, paste Client ID and Client secret, **Save**.
   The "Callback URL" shown there is the one for step 4a.2.
2. **Authentication** → **URL Configuration**:
   - Site URL: the Vercel address once it exists (step 7), e.g. `https://merry-farms-studio.vercel.app`.
   - Redirect URLs: add that address and `http://localhost:3000`.

## 5. Copy the app's keys

**Project Settings** → **API Keys** (or **Data API**):

- **Project URL**: `https://<project-ref>.supabase.co`
- **Publishable key** (`sb_publishable_…`), or on older screens the **anon public** key.

These two are safe in the app (the database rules protect the data). **Never** put the **secret** /
**service_role** key in the app, in git or in chat.

## 6. A login for the laptops

**Authentication** → **Users** → **Add user** → **Create new user**:

- Email: the `+worker` address from step 3; Password: a long generated one (password manager);
  tick **Auto Confirm User**.

Each laptop's worker signs in with this (asked once by `tools/worker.py setup`, saved only on that laptop).

## 7. Vercel

1. https://vercel.com → **Add New** → **Project** → import the GitHub repo `merry-farms-youtube`.
2. Project name: **merry-farms-studio**. **Root Directory: `web`** (Framework: Next.js, found by itself).
3. **Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL` = the Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = the publishable (or anon) key
4. **Deploy**. Then put the Vercel address into Supabase (step 4b.2) and open it on a phone: **Sign in with Google**.
   On Android: Chrome menu → **Add to Home screen**; on iPhone: Share → **Add to Home Screen**.

## 8. Tell Claude

Send only: the **Project URL**, the **publishable/anon key** and the **Vercel address**. Not the passwords or the
secret key. Then the laptop worker is switched to Supabase and tested.

## Check

- [ ] Project "Merry Farms Studio" created (Mumbai, Free)
- [ ] `schema.sql` run; `kv`, `members`, bucket `link` exist
- [ ] Family addresses and the `+worker` address in `members`
- [ ] Google client made; Google provider on in Supabase; test users added or app published
- [ ] Worker user created (auto-confirmed)
- [ ] Vercel project `merry-farms-studio`, root `web`, two env variables, deployed
- [ ] Vercel address in Supabase URL Configuration
- [ ] Sign-in works on a phone
- [ ] Project URL, publishable key and Vercel address sent to Claude

Note: a free Supabase project **pauses after 7 days without use**; daily use keeps it awake. If it pauses,
**Restore** it from the dashboard.
