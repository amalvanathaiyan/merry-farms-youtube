# Setup: publishing to YouTube from Merry Frames Studio

Once, about 20 minutes. Free (YouTube Data API v3, 10,000 units a day: about two videos a day on both channels).
After this, a video marked ready with a time in the Upload list is sent by the laptop by itself.

## The short way (17 Nov 2026): one client, nothing copied by hand, channels connected from the app

**Once, in Google Cloud** (console.cloud.google.com, a private window signed in only as **merryfarms4u@gmail.com**,
project **Merry Farms Studio**):

1. **APIs & Services → Library**: enable **YouTube Data API v3** and **Google Drive API**.
2. **Google Auth Platform → Branding**: app name **Merry Frames Studio**, support email merryfarms4u@gmail.com.
   **Data access → Add or remove scopes**: `…/auth/youtube.upload`, `…/auth/youtube.force-ssl` and `…/auth/drive`.
   **Audience → Publish app** ("In production"; in "Testing" Google signs the laptop out after 7 days).
3. **Clients → + Create client → Web application**, name **Merry Frames Studio**:
   * Authorised JavaScript origins: `https://merry-frames-studio.vercel.app` and `http://localhost:3000`
   * Authorised redirect URIs: `https://merry-frames-studio.vercel.app/connect` and `http://localhost:3000/connect`
   * **Create**, then **Download JSON**, on Amal-PC.

That is all. The laptop takes the downloaded file from the Downloads folder by itself within a minute (never put it
in git or chat; it may be deleted from Downloads afterwards), and shares only the client's public id with the app,
so nothing is set in Vercel and nothing is redeployed. More → Setup checklist ticks both Google lines.

**Each channel, by its owner, from any phone or computer:** in the app, More → **Channels** → the channel →
**Connect**. Google's sign-in opens; sign in with the account that owns the channel, choose the channel, **Allow**.
(Google says "hasn't verified this app": **Advanced → Go to Merry Frames Studio**; that is only about Google's
review of our private app.) The app comes back to its Connect page and the laptop finishes the connection and tests
it; the laptop must be on. The access is kept on the laptop only.

The older way below (a "Desktop app" client copied by hand, connecting at the laptop) still works.

## 1. Turn on the YouTube API (Google Cloud, Merry Farms account)

1. https://console.cloud.google.com, signed in as **merryfarms4u@gmail.com**, project **Merry Farms Studio**
   (`merry-farms-studio`). Use a private window if several Google accounts are signed in (`authuser=` problems).
2. **APIs & Services** → **Library** → search **YouTube Data API v3** → **Enable**.

## 2. The consent screen (Google Auth Platform)

1. **Branding**: app name **Merry Frames Studio**, support email merryfarms4u@gmail.com. Save.
2. **Data access** → **Add or remove scopes** → tick `…/auth/youtube.upload` and `…/auth/youtube.force-ssl`
   (captions and playlists) → **Update** → **Save**.
3. **Audience** → **Publish app** (to "In production"). In "Testing" Google signs the laptop out after 7 days.
   Google does not need to review it for our own use: at sign-in it shows "Google hasn't verified this app";
   choose **Advanced** → **Go to Merry Frames Studio (unsafe)**. That warning is about Google's review, not a danger.

## 3. The client for the laptop

1. **Clients** → **+ Create client** → type **Desktop app**, name **Merry Frames worker** → **Create**.
2. **Download JSON** and save it as
   `%LOCALAPPDATA%\MerryFarmsWorker\youtube-client.json`
   (paste that address into File Explorer's address bar to open the folder). Never put it in git or chat.

## 4. Connect each channel (on the laptop)

In PowerShell, in the project folder:

```powershell
resources\python\Scripts\python.exe tools\youtube.py connect merryfarms
```

A browser opens: sign in with the account that owns **@Merry-Farms** (merryfarms4u@gmail.com), choose the
**Merry Farms** channel if asked, **Allow**. The window says "Connected".

```powershell
resources\python\Scripts\python.exe tools\youtube.py connect nivajoynithin
```

This time sign in with the account that owns **@NivaJoyNithin**, choose that channel, **Allow**.

Check: `resources\python\Scripts\python.exe tools\youtube.py status`. Then restart the worker so the app shows it:
sign out of Windows and in again, or run `resources\python\Scripts\python.exe tools\worker.py install`.

## 5. In YouTube Studio (each channel, once)

- **Verify the channel with a phone number** (studio.youtube.com → Settings → Channel → Feature eligibility):
  needed for custom thumbnails and videos over 15 minutes.
- **Watermark**: Customization → Branding → Video watermark: `MerryFarms/brand/watermark-150.png` (or
  `NivaJoyNithin/brand/watermark-150.png`).
- **End screen**: after the first upload, add Subscribe + "Best for viewer" on its 10 s ending; for later videos use
  **Import from video**. (YouTube's API cannot set end screens.)

## What the laptop sends

Per channel with a time: the full-quality video (long and/or Short), title "Tamil | English · நாள் N" (Shorts get
#Shorts), the description from Details (the copyright line is always added), tags, category Pets & Animals,
private until the time then public (or public at once if the time has passed), the chosen thumbnail, Tamil captions
from the subtitles, and the channel's playlist ("எங்கள் பண்ணைப் பயணம் · Our farm journey" on Merry Farms,
"குடும்பப் பண்ணை · Our family farm" on NivaJoyNithin). Pause and Delete are in the Upload list.

## Check

- [ ] YouTube Data API v3 enabled
- [ ] Scopes youtube.upload and youtube.force-ssl added; app published
- [ ] Desktop client JSON saved as `%LOCALAPPDATA%\MerryFarmsWorker\youtube-client.json`
- [ ] Merry Farms connected
- [ ] NivaJoyNithin connected
- [ ] Both channels phone-verified; watermarks set

## More channels

Channels are listed in the app under More → Channels (shared as `channels.json`). After adding one there, connect it
on each laptop that should upload to it: `tools\youtube.py connect <channel id>` (the id is shown on that page).
YouTube's free allowance (10,000 units a day per Cloud project, about six uploads with thumbnails and captions) is
shared by all channels.

