# Setup: clips from Joy's phone to the laptop (Google Drive)

LOCKED 15 Nov 2026, account changed the same day: everything uses the **Merry Farms Google account** (the account
that owns the @Merry-Farms channel; its address is kept out of git). One-time setup, about 15 minutes.

## Why the Merry Farms account

The clips live in the Merry Farms account's Drive and use its free 15 GB. The laptop signs in to that same account,
so the app can delete clips once their video is published and really free the space. Joy's and the owner's personal accounts are
not used for clips. The same account also owns the Google Cloud project the app uses to upload videos.

Turn on **2-Step Verification** for the Merry Farms account (myaccount.google.com → Security), with the owner's
phone, because Joy's phone will also be signed in to it.

## Steps

### On Joy's phone (Android)

1. Open the **Google Drive** app (install it from the Play Store if needed).
2. Tap the profile picture (top right) → **Add another account** → sign in with the **Merry Farms** account.
3. Switch to the Merry Farms account (profile picture → choose it).
4. Tap **+** → **Folder** → name it **`Merry-Farms-Clips`** → **Create**.
5. Profile picture → **Settings** → **Data usage** (or **Backup and transfers**) → turn on
   **Transfer files only over Wi-Fi**, so a day's 1.5–2 GB doesn't use mobile data.

### On the laptop

6. Download **Google Drive for desktop** from https://www.google.com/drive/download/ and install it.
7. Sign in with the **Merry Farms** account.
8. Drive settings (gear icon) → **Preferences** → **Google Drive** → choose **Stream files**.
9. Open File Explorer: a new drive appears (usually **`G:`**). Check that **`G:\My Drive\Merry-Farms-Clips`** is there.
10. Send the exact folder path to Claude, so the app uses it.

### Every day (Joy)

11. In the Drive app, **check the Merry Farms account is selected**, open **Merry-Farms-Clips** → **+** → **Folder** →
    name it with the day, e.g. **`day10`**.
12. Open `day10` → **+** → **Upload** → select the day's clips → upload on Wi-Fi.
    No renaming needed: the app sorts clips by the time they were recorded.

## How space is kept free

- After a day's video is published, the app deletes that day's clips from Drive **and empties them from Drive's
  Trash** (deleted files still count against the 15 GB for 30 days until the Trash is emptied).
- Don't send clips through WhatsApp as videos: WhatsApp shrinks them. (Sent as a **Document** they keep full
  quality, as a fallback.)

## Check

Working 16 Nov 2026: `G:\My Drive\Merry-Farms-Clips` syncs to the laptop. Day folders may be named by date
(`20261116`) or `dayNN`. Clips must be uploaded **from the camera folder** (Drive app → + → Upload), never shared
from WhatsApp or the gallery's share menu, which shrinks them and drops the recording time.

- [x] 2-Step Verification on for the Merry Farms account
- [x] Merry Farms account added to the Drive app on Joy's phone; `Merry-Farms-Clips` folder created in it
- [ ] Wi-Fi-only uploads turned on in the phone app
- [x] Drive for desktop installed on the laptop, signed in as Merry Farms, set to Stream files
- [x] `G:\My Drive\Merry-Farms-Clips` visible in File Explorer
- [x] Folder path sent to Claude
