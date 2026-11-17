# Plan: one name everywhere, "Merry Frames Studio"

The app is already called **Merry Frames Studio** on screen. Behind it, older names remain: "Merry Farms Studio"
(the Supabase project and some docs), "merry-farms-youtube" (the repository), "MerryFarmsWorker" (the laptop folder)
and "Merry-Farms-Clips" (the Drive folder). This plan changes them in a safe order. **Nothing here has been done
yet**; each step waits for the owner's go-ahead.

What stays: **Merry Farms** and **NivaJoyNithin** are channel names, not the app's. The Merry Farms Google account,
the channels, the Merry Egg and "© Merry Frames" do not change.

## Step 1: words only (safe, any time; about 30 minutes)

| Where | Now | Becomes |
|---|---|---|
| Docs (STATUS, setup guides, web/README), comments in `tools/link.py`, `tools/link_supabase.py`, `web/supabase/schema.sql` | Merry Farms Studio | Merry Frames Studio |
| `web/package.json` name | merry-farms-studio | merry-frames-studio |
| Google sign-in screens (Google Cloud → Branding: app name) | whatever was typed | Merry Frames Studio |
| Supabase project display name (Settings → General) | Merry Farms Studio | Merry Frames Studio |

Renaming the Supabase project changes only its label; its address (`cwgjwbhjlxnlbhmyqlnn.supabase.co`) and keys stay.

## Step 2: the repository (5 minutes, then one command on each laptop)

GitHub → the repository → Settings → rename `merry-farms-youtube` to `merry-frames-studio`. GitHub forwards the old
address. On each laptop, `git remote set-url origin https://github.com/amalvanathaiyan/merry-frames-studio.git`.
Vercel follows the rename by itself. The laptop folder name can stay; if it is renamed, run
`tools/worker.py install` again so the Startup shortcut points to the new place.

## Step 3: the laptop's own folder (with a worker update)

`%LOCALAPPDATA%\MerryFarmsWorker` (settings, the worker password, YouTube access, caches) becomes
`%LOCALAPPDATA%\MerryFramesStudio`. The worker would move it by itself on first start: copy, check, then remove the
old one. The protected files (password, YouTube access) are encrypted for the Windows user, not the folder, so they
keep working after the move. Paths in `tools/worker.py`, `tools/clips.py`, `tools/youtube.py`, `tools/link_supabase.py`,
`tools/setup-laptop.ps1` and the docs change together. The Startup shortcut is already "Merry Frames worker".

## Step 4: the Drive folder (last, at a quiet time)

`Merry-Farms-Clips` becomes `Merry-Frames-Clips` (15 files mention it: `tools/clips.py`, `src/lib/drive-upload.ts`,
the Clips and Help pages, Tamil texts, docs). Risk: clip names in `edit.json` files are kept as `drive:<day>/<file>`,
without the folder name, so built videos are not affected. Order:
1. Update the code to look for **both** names (new first), deploy, restart the workers.
2. Rename the folder in Google Drive (the web or the app); Drive for desktop follows on every laptop.
3. Check Clips in the app shows every day; then remove the old name from the code.

## Step 5: check

Sign in on a phone, open Clips, build one draft, run Settings → "How this app is connected", test a channel
connection, and search the code: `git grep -n "Merry Farms Studio\|MerryFarmsWorker\|Merry-Farms-Clips"` should only
find this plan.
