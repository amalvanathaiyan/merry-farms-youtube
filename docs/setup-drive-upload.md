# Uploading to Google Drive from the app (once, free)

The **Add clips** page sends videos straight from a phone or laptop into `Merry-Farms-Clips/<YYYYMMDD>/` in Google
Drive: any size, original quality, nothing through Supabase. The app needs a Google sign-in client for that.
Use the same Google Cloud project as YouTube (`docs/setup-youtube.md`); it costs nothing.

1. https://console.cloud.google.com → choose the project → **APIs & Services → Library** → **Google Drive API** →
   **Enable**.
2. **Google Auth Platform → Data access → Add or remove scopes** → add
   `https://www.googleapis.com/auth/drive` (Merry Farms only: it lets the app find the hand-made Merry-Farms-Clips
   folder) **and** `https://www.googleapis.com/auth/drive.file` (every other studio: only the files the app makes, in
   the studio's own Drive; not a restricted permission) → Save.
3. **Audience**: while the app is in *Testing*, add every Google account that will upload (also each outside
   studio's own Google account) (for example the Merry
   Farms account) under **Test users**. Google shows a "Google hasn't verified this app" screen the first time:
   choose **Continue**. Nothing has to be verified for a family app with test users.
4. **Clients → Create client** → type **Web application**, name `Merry Frames Studio`.
   **Authorised JavaScript origins**: the Vercel address (for example `https://merry-frames-studio.vercel.app`) and,
   for testing on the laptop, `http://localhost:3000`. No redirect URIs are needed. **Create**.
5. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`; it is not a secret, there is no client secret to
   copy for this) and add it in Vercel → the project → **Settings → Environment Variables** as
   `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, then **Redeploy**. For the laptop, add the same line to `web/.env.local`.

Then: Clips → **Add clips** → **Choose videos**. The first time, Google asks which account; choose the Merry Farms
account (the one that owns Merry-Farms-Clips). The sign-in lasts about an hour and is never stored.
