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
  ('<owner's email>', 'Owner'),
  ('<Joy's email>', 'Joy'),
  ('<Nithin's email>', 'Nithin'),
  ('<Merry Farms Gmail address, with +worker before the @>', 'Laptop worker');
```

The last one is the laptops' own login (step 6). Gmail delivers `name+worker@gmail.com` to `name@gmail.com`, so no
new mailbox is needed. Anyone not in this list can open the app but sees nothing and can change nothing.

## 4. Email sign-in (decided 16 Nov 2026, instead of Google)

People sign in with their email: Supabase sends a link and a code; tapping the link (in a browser) or typing the
code (in the app on the home screen) signs them in, and the phone stays signed in. No passwords, nothing in Google
Cloud. Only addresses added as users here can sign in, and only those also in `members` (step 3) see anything.

1. **Authentication** → **Sign In / Providers** → **Email**: **Enable Email provider** on; **Confirm email** on;
   **Save**. (Everything else off: no Google, no "Allow new users to sign up" needed.)
2. **Authentication** → **Users** → **Add user** → **Create new user**, for each person who may sign in
   (now: merryfarms4u@gmail.com): their email, a long generated password (never used; sign-in is by email),
   tick **Auto Confirm User**, **Create user**.
3. **Authentication** → **Emails** → **Magic Link**: so the email also carries a code, replace the body with:

   ```html
   <h2>Sign in to Merry Farms Studio</h2>
   <p><a href="{{ .ConfirmationURL }}">Tap here to sign in</a></p>
   <p>Or type this code in the app: <b>{{ .Token }}</b></p>
   ```

   Subject: **Merry Farms Studio sign-in**. **Save**.
4. **Authentication** → **URL Configuration**:
   - Site URL: the Vercel address once it exists (step 7), e.g. `https://merry-frames-studio.vercel.app`.
   - Redirect URLs: add that address and `http://localhost:3000`.

The free plan sends only a few sign-in emails an hour; enough for a family (a phone stays signed in).
Adding Joy or Nithin later: step 3 (members) + step 4.2 (user).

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
2. Project name: **merry-frames-studio** (the app is called Merry Frames Studio; the Supabase project keeps its name). **Root Directory: `web`** (Framework: Next.js, found by itself).
3. **Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL` = the Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = the publishable (or anon) key
4. **Deploy**. Then put the Vercel address into Supabase (step 4.4) and open it on a phone: type the email, then
   tap the link or type the code from the email.
   On Android: Chrome menu → **Add to Home screen**; on iPhone: Share → **Add to Home Screen**.

## 8. Tell Claude

Send only: the **Project URL**, the **publishable/anon key** and the **Vercel address**. Not the passwords or the
secret key. Then the laptop worker is switched to Supabase and tested.

## Check

- [ ] Project "Merry Farms Studio" created (Mumbai, Free)
- [ ] `schema.sql` run; `kv`, `members`, bucket `link` exist
- [ ] Family addresses and the `+worker` address in `members`
- [ ] Email provider on; owner added as a user; Magic Link email shows the code
- [ ] Worker user created (auto-confirmed)
- [ ] Vercel project `merry-frames-studio`, root `web`, two env variables, deployed
- [ ] Vercel address in Supabase URL Configuration
- [ ] Sign-in works on a phone
- [ ] Project URL, publishable key and Vercel address sent to Claude

Note: a free Supabase project **pauses after 7 days without use**; daily use keeps it awake. If it pauses,
**Restore** it from the dashboard.

## Tenants and sign-in the Farm For You way (17 Nov 2026)

1. SQL editor: run `web/supabase/2026-11-17-tenants.sql`, then `web/supabase/2026-11-17-sign-in.sql`.
2. Authentication → Sign In / Providers → Email: switch **off** "Confirm email" (family logins have no mailbox).
   Keep "Allow new users to sign up" on: a sign-up without a membership sees nothing.
3. Authentication → URL Configuration: the Vercel address and `http://localhost:3000` in Redirect URLs (the
   "Forgot password" link opens `/account?reset=1`).
4. Sign in once with the email code, then More → **Password and sign-in**: set your password and a username.
   From then on: email or username + password. The email code stays as a fallback.
5. Family members: More → Password and sign-in → **Add a family member** (Family ID, name, role, first password).
   They sign in on the **Family ID** tab. You give them a new password if they forget it.

