# App plan: from shoot to YouTube, run from a PWA

Decided 16 Nov 2026. Replaces the earlier "PWA on the laptop" idea.

## Rules

- **Free tools only.** No paid APIs or subscriptions beyond what the family already has.
- **The PWA is where people work** (owner, Joy, Nithin; phone or any browser). Hosted on **Vercel** (Hobby plan, free).
- **A laptop does the heavy work** (analysis, voice-over, editing, rendering, uploading). Nobody needs to sit at it:
  it runs a background worker that starts with Windows.
- **Not tied to one laptop** (decided 16 Nov 2026). Any Windows laptop with the worker installed and signed in can do
  the work; nothing lives only on one laptop (see "Any laptop" below).

## How the parts talk: two options, kept open

**Google Drive always carries Joy's clips** to the laptop (`Merry-Farms-Clips/<day>/`, synced to
`G:\My Drive\Merry-Farms-Clips`). For everything else between the PWA and the laptop (jobs, status, previews,
feedback, approvals) there are two options. Both are free; we build whichever turns out easier and can switch later.

| | **A. Supabase** (a second free project, separate from Farm For You) | **B. Google Drive** (folder `Merry-Farms-App/`) |
|---|---|---|
| Sign-in | Supabase email sign-in (link or code), limited to the owner, Joy and Nithin | Google sign-in with limited Drive access (`drive.file` + Drive picker) |
| Clip list in the PWA | the laptop sends it (new clips appear once the laptop has seen them) | the PWA reads Drive directly |
| Progress | live ("analysing", "building v2", "ready") | the laptop checks Drive about every 20 s |
| Previews | Supabase Storage, 1 GB: keep only the latest preview per video, delete after publishing | Drive (15 GB, shared with clips) |
| Watch-outs | 2 free projects per account (Farm For You + this); a free project pauses after 7 days unused | Google's permission screens; slower updates |

Both work with the laptop off for reviewing; new builds wait until it is back on. The PWA shows when the laptop was
last seen.

**To keep the choice open, the PWA and the laptop talk only through one small "link" layer** with the same
operations in both options: list clips, send a job, report progress, save a file (`edit.json`, previews), read
feedback and approvals. Option A or B is a setting, not a rewrite. What it stores, either way:

```
plan                    shoot plan, shot ticks
episodes/<id>/
  jobs                  requests from the PWA (analyse, build, publish …) and their progress
  analysis.json         what the laptop found in the clips
  edit.json             THE edit: clips, trims, order, voice lines, music, per-channel settings
  preview-vN.mp4        720p previews (full-quality videos stay on the laptop)
  feedback-vN.json      notes from the PWA
status                  laptop heartbeat ("last seen")
```

**`edit.json` is the centre.** The suggested script, typed changes and feedback all only change this file; the laptop
always builds the video from it the same way, so any version can be rebuilt.

## Flow

1. **Shoot plan** (PWA): today's day number, shots to film, tips; Joy ticks shots. The plan's facts (birds, age,
   feed) feed the script.
2. **Pick clips** (PWA): clips listed by day → choose a day or single clips, for a plan day or a one-off video → name
   the episode. Each clip is checked:
   resolution, bitrate, recording time, portrait/landscape, too dark/shaky.
3. **Analyse** (laptop): ffmpeg scene changes and frames, faster-whisper for speech, loudness. Only when asked
   ("Suggest lines"; see "Keeping AI use to a minimum"), **Claude Code in headless mode** (`claude -p`, on the existing
   Claude plan, no API cost) reads the frames, transcript and the day's plan and suggests: clip order and trims, the Short's best 30–50 s, Tamil voice-over lines timed to clips
   ([bracketed] facts it can't see), titles/descriptions/tags for both channels, a thumbnail frame.
4. **Script** (PWA): review line by line beside clip thumbnails; edit, add, delete, or type the whole script yourself.
   Choose the voice (list below), with samples to listen to.
5. **Build** (laptop): voice-over, both channel versions, Short, thumbnails. A 720p preview is saved through the link layer.
6. **Preview and feedback** (PWA): tabs per channel and Short; quick controls (trim, reorder, drop clip, voice speed,
   music volume, edit a line) change `edit.json` directly; a free-typed note pinned to a time ("at 0:42 …") is turned
   into `edit.json` changes by Claude Code when you press "Ask Claude". Each round is a new version; compare versions.
7. **Publish** (PWA → laptop): approve, set date and time per channel; the laptop uploads as private with a publish
   time and sets the thumbnail (YouTube Data API, free quota). Video list: scheduled / live / paused (private) /
   delete. The day's clips are cleared from Drive and its Trash only **after the video is published** (any laptop may
   need them to rebuild until then).

## Any laptop

- **Install once per laptop:** one setup script fetches the free tools (ffmpeg, Python with the voice and speech
  tools, the Chrome helper for animations) into the worker's folder. Chrome or Edge is already on Windows.
- **Sign in once per laptop:** the worker shows a short code; someone signed in to the PWA approves it under
  Settings → Laptops. The worker then gets its own access to the link (Supabase or Drive), Google Drive (clips) and
  YouTube. Tokens are stored encrypted on that laptop; "Remove laptop" in the PWA cuts it off.
- **Clips are fetched from Drive by the worker itself** (Drive API), so a laptop needs no Drive for desktop. A laptop
  that has Drive for desktop may read the synced folder instead (faster, no download).
- **Nothing lives only on a laptop:** `edit.json`, previews, job state and settings are in the link; full-quality
  videos can always be rebuilt from `edit.json` + the clips, and the clips stay in Drive until publishing.
- **Several laptops on at once:** each job is claimed by one laptop (its name shows on the job); the PWA lists the
  laptops with "last seen". If a laptop stops mid-job, the job goes back to the queue after a few minutes.
- **Claude, automatic mode:** uses the Claude Code sign-in of the laptop that takes the job; a laptop without it
  hands the job over to manual mode (or to a laptop that has it).

**Phones (16 Nov 2026):** everything people do is in the PWA, so it works on any phone, including manual Claude
mode (the PWA copies the request and saves the picture sheet; paste both into the Claude app or claude.ai, then paste
the answer back). The heavy work stays on a laptop: a phone cannot run the worker in the background, and building
videos in the browser would be slow and drain the battery. The laptop does not need anyone at it.

## The channels from the app (YouTube Data API, free)

| In the PWA | Through the API |
|---|---|
| Upload, schedule, pause (private), delete videos; titles, descriptions, tags, captions (`.srt`), playlists | Yes |
| Custom thumbnails | Yes, once the channel is phone-verified |
| **Banner** (from each channel's `brand/banner-2560x1440.png`, or a new one) | Yes (`channelBanners.insert` + `channels.update`) |
| **Watermark** on videos | Yes (`watermarks.set` / `unset`) |
| Channel description, keywords, links to other channel | Description and keywords yes (`brandingSettings`) |
| Comments: read, reply, hide | Yes |
| Views, watch time, subscribers per video and channel | Yes (YouTube Analytics API) |
| **Profile picture (logo)**, channel name and handle, inviting Managers, phone verification | **No**: YouTube Studio only; the PWA links to the right Studio page |

Free quota: 10,000 units a day per Cloud project; an upload costs about 1,600, so about 6 uploads a day, plenty.

## Keeping AI use to a minimum

Goal: a normal day's video needs **no Claude at all**. Claude is a button, not a step in the flow.

| Step | Done without AI | Claude only when |
|---|---|---|
| Voice-over script | The shoot plan holds each day's shots and Tamil lines. The app fills the [bracketed] facts from a short form (day, birds, age, feed, weight) and puts each line on its shot's clip. | A clip matches no planned shot, or you press "Suggest lines" |
| Matching clips to shots | Plan shot order + recording time; later, Joy tags clips to shots at upload (phase 5) | — |
| Trims and timing | ffmpeg finds scene changes, dark and shaky parts; each clip is fitted to its voice line's length | — |
| Short | The plan's "best shot" of the day, else the clip with the most movement | — |
| Thumbnail | Sharpest, brightest frame of the best shot + the channel's brand template | — |
| Titles, descriptions, tags | Templates per channel from the plan's day title, e.g. `நாள் {n}: {title_ta} · Day {n}: {title_en}` | You press "Suggest title" |
| Feedback | Buttons and sliders change `edit.json` directly | A free-typed note sent with "Ask Claude" |
| Family voices (NivaJoyNithin) | faster-whisper on the laptop (local, free) | — |

- Every line you write or correct is saved to a phrase library per kind of shot (feeding, water, weighing …) and
  reused on later days.
- Claude is still worth it for writing the **next month's shoot plan and Tamil lines**: about one session a month.
- **Two ways to use Claude, chosen in Settings** (decided 16 Nov 2026):
  - **Automatic** (switch on/off): the laptop worker sends the request through **Claude Code** (`claude -p`) on the
    Claude account signed in on the laptop (the free claude.ai plan does not include Claude Code). The app's requests
    share that account's limits, which reset every few hours.
  - **Manual ("copy mode")**: the PWA prepares the request (frames and text) to copy into any claude.ai chat, including
    the free plan, and has a box to paste the answer back. Costs nothing.
- **When a feature needs Claude** ("Suggest lines", "Suggest title", "Ask Claude" on a note, the monthly shoot plan):
  - Automatic **on** → it runs automatically. If the limit is reached, the request waits for the reset and the PWA
    shows "Claude is resting until hh:mm", with a button to do it manually now instead.
  - Automatic **off** → the PWA asks: **"Do it manually"** (opens copy mode) or **"Turn on automatic"** (switches it on
    in Settings and runs it).
  - The pasted or automatic answer goes through the same check before it changes `edit.json`, so both ways give the
    same result.
- Consider a Claude subscription only if automatic requests keep waiting for resets (the PWA counts them).
- **Claude usage meter on every edit** (decided 16 Nov 2026): each episode shows what Claude did for it — each
  request (what for, automatic or manual, when, which laptop), its size (tokens in and out, from Claude Code's
  `--output-format json` result; for manual mode the size of what was copied) and a running total for the episode.
  The PWA header shows the same for the month across all episodes, and "Claude is resting until hh:mm" when a limit
  was reached. Kept in the link (`episodes/<id>/claude.json`, `claude-usage.json`).
- Settings also has an **"AI off"** switch (the buttons are hidden; everything else still works) and a count of
  Claude uses this month. Each use is one request per episode with small frames (one per clip), and the answer is
  saved so the same clips are never analysed twice.

## Voices (all free, all allowed on YouTube)

| Voice | Runs | Limit | Tamil voices |
|---|---|---|---|
| Microsoft Azure Speech, Free (F0) tier | online | 500,000 characters/month, stops at the limit (never charges) | Pallavi, Valluvar (India); Saranya, Kumar (Sri Lanka); Kani, Surya (Malaysia); Venba, Anbu (Singapore) |
| Google Cloud Text-to-Speech, free monthly amount | online | free amount per month; billing must be on, so set a ₹0 budget alert | 38: 30 Chirp3-HD, 4 WaveNet, 4 Standard |
| Indic Parler-TTS (AI4Bharat, Apache 2.0) | laptop | none (slow on CPU) | Jaya, Kavitha; voice described in words |
| IndicF5 (AI4Bharat, MIT) | laptop | none | copies a voice from a short recording, **only with that person's permission** (e.g. Nithin or Joy) |

ElevenLabs (Mandira, voice ID `IC6fkbI5BN65xFmhUCbY`): only for listening tests, not in published videos — the free
plan is non-commercial and requires crediting ElevenLabs. Not used: Sarvam — free credit runs out once.
edge-tts (current tool) gives the same Microsoft voices unofficially; it is replaced by Azure F0.

In the PWA every voice has the same Tamil sample line to compare; each channel has a default voice, changeable per
video.

## Sign-in and keys

- PWA: each person signs in separately (option A: Supabase sign-in; option B: Google sign-in with `drive.file`).
  Only the owner, Joy and Nithin are allowed.
- Laptop worker: signs in once as the Merry Farms account (Drive, YouTube), plus the link layer's own key for option
  A. Tokens and voice keys encrypted on the laptop, never in git or in the PWA.

## Build order

1. **Render command** on the laptop: clips + `edit.json` → both channel videos, Short, thumbnails.
2. **Laptop worker**: the link layer (option A or B), watches for jobs, analyses clips, suggests the script (Claude Code headless), renders previews.
3. **PWA on Vercel**: shoot plan, clip picker, script and voice choice, preview and feedback.
4. **Publishing and channel**: upload, schedule, pause, delete, video list; banner, watermark, description, comments,
   stats.
5. Optional: Joy uploads through the PWA, tagging each clip to its shot, with a quality check at upload.

## Decided 16 Nov 2026

- **Orientation:** long videos are filmed in **landscape** (phone held sideways); portrait clips go to **Shorts**.
  Joy's first clip (`20261116/feeder_set_up_20261116.mp4`, portrait) becomes a Short.
- **Approval:** anyone allowed to sign in to the PWA can approve, schedule, pause and delete. Sign-in is limited to
  a list of Google accounts (owner, Joy, Nithin); there are no separate roles.
