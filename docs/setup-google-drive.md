# Setup: clips from Joy's phone to the laptop (Google Drive)

LOCKED 15 Nov 2026. One-time setup, about 15 minutes. After this, Joy's clips appear on the laptop by themselves.

## Why Joy's account

The clips belong to Joy's Google account, so they use her free 15 GB. Only her account can truly delete them and
free that space, so the laptop signs in to Drive with **Joy's** account (yours can be added as well).

## Steps

### On Joy's phone

1. Install **Google Drive** (Play Store or App Store) if it isn't there, and sign in with Joy's Google account.
2. Tap **+** → **Folder** → name it **`Farm clips`** → **Create**.
3. In the Drive app: profile picture → **Settings** → **Data usage** (or **Backup and transfers**) → turn on
   **Transfer files only over Wi-Fi**, so a day's 1.5–2 GB doesn't use mobile data.

### On the laptop

4. Download **Google Drive for desktop** from https://www.google.com/drive/download/ and install it.
5. Sign in with **Joy's** Google account.
6. Drive settings (gear icon) → **Preferences** → **Google Drive** → choose **Stream files**.
7. Open File Explorer: a new drive appears (usually **`G:`**). Check that **`G:\My Drive\Farm clips`** is there.
8. Send the exact folder path to Claude, so the app uses it.

### Every day (Joy)

9. In the Drive app, open **Farm clips** → **+** → **Folder** → name it with the day, e.g. **`day10`**.
10. Open `day10` → **+** → **Upload** → select the day's clips → upload on Wi-Fi.
    No renaming needed: the app sorts clips by the time they were recorded.

## How space is kept free

- After the app copies a day's clips to the laptop, it deletes them from Drive **and empties them from Drive's
  Trash** (deleted files still count against the 15 GB for 30 days until the Trash is emptied).
- Don't send clips through WhatsApp as videos: WhatsApp shrinks them. (Sent as a **Document** they keep full
  quality, as a fallback.)

## Check

- [ ] `Farm clips` exists in Joy's Drive
- [ ] Wi-Fi-only uploads turned on in the phone app
- [ ] Drive for desktop installed on the laptop, signed in as Joy, set to Stream files
- [ ] `G:\My Drive\Farm clips` visible in File Explorer
- [ ] Folder path sent to Claude
