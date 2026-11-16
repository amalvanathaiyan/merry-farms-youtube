# App plan: from shoot to YouTube, run from a PWA

Decided 16 Nov 2026. Replaces the earlier "PWA on the laptop" idea.

## Rules

- **Free tools only.** No paid APIs or subscriptions beyond what the family already has.
- **The PWA is where people work** (owner, Joy, Nithin; phone or any browser). Hosted on **Vercel** (Hobby plan, free).
- **The laptop does the heavy work** (analysis, voice-over, editing, rendering, uploading). Nobody needs to sit at it:
  it runs a background worker that starts with Windows.

## How the parts talk: Google Drive

Everything goes through the Merry Farms account's Drive. No server, no open ports, works from anywhere.

```
Merry-Farms-Clips/<day>/        Joy's clips (uploaded from the camera folder with the Drive app)
Merry-Farms-App/
  plan/                         shoot plan, shot ticks
  episodes/<id>/
    job-*.json                  requests from the PWA (analyse, build, publish …)
    analysis.json               what the laptop found in the clips
    edit.json                   THE edit: clips, trims, order, voice lines, music, per-channel settings
    preview-vN.mp4              720p previews (full-quality videos stay on the laptop)
    feedback-vN.json            notes from the PWA
  status.json                   laptop heartbeat ("last seen"), job progress
```

The laptop checks Drive about every 20 s. If it is off, jobs wait; the PWA shows when it was last seen.

**`edit.json` is the centre.** The suggested script, typed changes and feedback all only change this file; the laptop
always builds the video from it the same way, so any version can be rebuilt.

## Flow

1. **Shoot plan** (PWA): today's day number, shots to film, tips; Joy ticks shots. The plan's facts (birds, age,
   feed) feed the script.
2. **Pick clips** (PWA): Google Drive picker → choose a day folder or clips → name the episode. Each clip is checked:
   resolution, bitrate, recording time, portrait/landscape, too dark/shaky.
3. **Analyse** (laptop): ffmpeg scene changes and frames, faster-whisper for speech, loudness. Then **Claude Code in
   headless mode** (`claude -p`, on the existing Claude plan, no API cost) reads the frames, transcript and the day's
   plan and suggests: clip order and trims, the Short's best 30–50 s, Tamil voice-over lines timed to clips
   ([bracketed] facts it can't see), titles/descriptions/tags for both channels, a thumbnail frame.
4. **Script** (PWA): review line by line beside clip thumbnails; edit, add, delete, or type the whole script yourself.
   Choose the voice (list below), with samples to listen to.
5. **Build** (laptop): voice-over, both channel versions, Short, thumbnails. A 720p preview goes to Drive.
6. **Preview and feedback** (PWA): tabs per channel and Short; quick controls (trim, reorder, drop clip, voice speed,
   music volume, edit a line) and notes pinned to a time ("at 0:42 …"), which Claude Code turns into `edit.json`
   changes. Each round is a new version; compare versions.
7. **Publish** (PWA → laptop): approve, set date and time per channel; the laptop uploads as private with a publish
   time and sets the thumbnail (YouTube Data API, free quota). Video list: scheduled / live / paused (private) /
   delete. Afterwards the day's clips are cleared from Drive and its Trash.

## Voices (all free, all allowed on YouTube)

| Voice | Runs | Limit | Tamil voices |
|---|---|---|---|
| Microsoft Azure Speech, Free (F0) tier | online | 500,000 characters/month, stops at the limit (never charges) | Pallavi, Valluvar (India); Saranya, Kumar (Sri Lanka); Kani, Surya (Malaysia); Venba, Anbu (Singapore) |
| Google Cloud Text-to-Speech, free monthly amount | online | free amount per month; billing must be on, so set a ₹0 budget alert | 38: 30 Chirp3-HD, 4 WaveNet, 4 Standard |
| Indic Parler-TTS (AI4Bharat, Apache 2.0) | laptop | none (slow on CPU) | Jaya, Kavitha; voice described in words |
| IndicF5 (AI4Bharat, MIT) | laptop | none | copies a voice from a short recording, **only with that person's permission** (e.g. Nithin or Joy) |

Not used: ElevenLabs (Mandira) — the free plan has no commercial licence; Sarvam — free credit runs out once.
edge-tts (current tool) gives the same Microsoft voices unofficially; it is replaced by Azure F0.

In the PWA every voice has the same Tamil sample line to compare; each channel has a default voice, changeable per
video.

## Sign-in and keys

- PWA: Google sign-in, each person separately; Drive access limited to files the app made or picked (`drive.file`
  plus the picker), so Google does not need to review the app.
- Laptop worker: signs in once as the Merry Farms account (Drive, YouTube). Tokens and voice keys encrypted on the
  laptop, never in git or in the PWA.

## Build order

1. **Render command** on the laptop: clips + `edit.json` → both channel videos, Short, thumbnails.
2. **Laptop worker**: watches Drive, analyses clips, suggests the script (Claude Code headless), renders previews.
3. **PWA on Vercel**: shoot plan, clip picker, script and voice choice, preview and feedback.
4. **Publishing**: upload, schedule, pause, delete, video list.
5. Optional: Joy uploads through the PWA, tagging each clip to its shot, with a quality check at upload.

## Decided 16 Nov 2026

- **Orientation:** long videos are filmed in **landscape** (phone held sideways); portrait clips go to **Shorts**.
  Joy's first clip (`20261116/feeder_set_up_20261116.mp4`, portrait) becomes a Short.
- **Approval:** anyone allowed to sign in to the PWA can approve, schedule, pause and delete. Sign-in is limited to
  a list of Google accounts (owner, Joy, Nithin); there are no separate roles.
