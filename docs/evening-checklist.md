# Owner's setup checklist (planned for the evening of 17 Nov 2026)

Everything else is built and pushed; these steps need the owner's accounts. Do them in this order. Each step says how
to check it worked.

**Easiest:** open the app's **More → Setup checklist** (on the Vercel address once step 3 is done, or on the laptop's
app before that). It checks each step for real and ticks it as soon as it works, and says what is wrong if not.

## 1. Supabase: database rules (about 5 minutes)

Supabase → project "Merry Farms Studio" → **SQL editor**:

1. Paste and run `web/supabase/2026-11-17-tenants.sql` (tenants, roles, portal admins, the public application page).
2. Paste and run `web/supabase/2026-11-17-sign-in.sql` (usernames, family logins, read-only viewers).
3. Check: `select public.is_portal_admin();` → `true` when run as yourself in the app (in the SQL editor it may
   say false, which is fine).

## 2. Supabase: sign-in settings (2 minutes)

- **Authentication → Sign In / Providers → Email:** switch **off** "Confirm email". Keep "Allow new users to sign up" on.
- **Authentication → URL Configuration → Redirect URLs:** add the Vercel address (step 3) and `http://localhost:3000`.

## 3. Vercel: put the app online (10 minutes)

1. vercel.com → Add New → Project → import the GitHub repository `merry-farms-youtube`, name it
   `merry-frames-studio`, **Root Directory `web`**.
2. Environment variables: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the same values as in
   `web/.env.local`; never the secret/service key). Deploy.
3. Add the address Vercel gives you to Supabase's Redirect URLs (step 2).
4. Check: open the address on your phone; the sign-in screen appears.

## 4. Your password (2 minutes)

1. On the sign-in screen, the **Email code** tab: sign in with your email once.
2. More → **Password and sign-in**: set a password and a username.
3. Check: sign out, then sign in on the first tab with your username and password, on the laptop and the phone.
4. Optional: **Add a family member** (Family ID, name, role, first password); they use the **Family ID** tab.

## 5. Google Cloud: YouTube and Drive (20 minutes)

One Google Cloud project (console.cloud.google.com):

1. **APIs & Services → Library:** enable **YouTube Data API v3** and **Google Drive API**.
2. **Google Auth Platform → Branding:** app name "Merry Frames Studio". **Audience:** add as Test users the Google
   accounts that own the channels (and the Merry Farms account for Drive).
3. **Clients → Create client → Desktop app** → download the JSON → save it on Amal-PC as
   `%LOCALAPPDATA%\MerryFarmsWorker\youtube-client.json` (details: `docs/setup-youtube.md`).
4. **Clients → Create client → Web application**, JavaScript origins: the Vercel address and `http://localhost:3000`.
   Copy its Client ID into Vercel as `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, then **Redeploy** (details:
   `docs/setup-drive-upload.md`).
5. Data access (scopes): `youtube.upload`, `youtube.force-ssl` and `drive`.

## 6. Connect the channels (5 minutes, at Amal-PC)

In the app: More → **Channels** → for Merry Farms, **Connect** on Amal-PC → sign in with that channel's Google
account in the browser that opens on the laptop. Then the same for NivaJoyNithin. Then **Test**: the channel's name,
subscribers and videos appear.

## 7. YouTube Studio (5 minutes)

- Upload the new NivaJoyNithin channel picture and banner: `NivaJoyNithin/brand/profile-800.png` and
  `NivaJoyNithin/brand/banner-2560x1440.png`.
- Phone-verify both channels (needed for custom thumbnails).

## 8. Try it together

- The first real upload: a video marked Ready → Upload list → a time → it goes out.
- Clips → Add clips → **Upload to Google Drive** from the phone.
- A test application on `/apply`, then approve it on More → Tenants.
- Optional: Settings → **Where big files are kept → On this studio's laptop**, then play a draft on the laptop and
  on the phone.

## Good to know

- Supabase's built-in email sends only a few messages an hour (Forgot password). Fine for one family; more studios
  need a free email service later.
- Nothing above is urgent for the laptop: it keeps working as now until these steps are done.
