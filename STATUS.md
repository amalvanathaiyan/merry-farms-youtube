# Where things stand

Read this first in a new session, with README.md. Update it in the same commit as each change.

_Last updated: 16 Nov 2026_

## Channels

| Channel | State |
|---|---|
| Merry Farms | **Created 15 Nov 2026**, handle **@Merry-Farms**, on its own dedicated Google account (kept out of git). Art ready in `MerryFarms/brand/` (Merry Egg, LOCKED in the app repo). Still to do in YouTube Studio: upload the art, set the watermark, invite Joy (and the owner's own account) as Managers, verify with a phone number. |
| NivaJoyNithin | Existing family channel, **renamed** on 15 Nov 2026: name NivaJoyNithin, handle **@NivaJoyNithin** (was @joicevelankanni6485). Design **LOCKED** (`NivaJoyNithin/brand/BRAND.md`). Full art set built (`tools/build_njn_brand.py`); upload to YouTube Studio still to be confirmed. |

Joy is the mother, Niva her daughter, Nithin her son. Content: the farm's journey from the first chicks. No delivery,
ordering or selling for now.

## Done

- Portable tools in `resources/` (ffmpeg 8.1, faster-whisper, edge-tts); Tamil subtitles via ASS with complex shaping.
- Tamil AI voice test (Pallavi, Valluvar) in `episodes/000-voice-test/`.
- 30-day filming plan for Batch 1 (Sonali, arrived 7 Nov 2026): https://claude.ai/artifact/M5tAiqv6MNtz87UYJQKHEF
- Shooting sheet for Joy, 16–22 Nov, in Tamil, with Joy's Google Drive steps (days 10–16, family moments for NivaJoyNithin): https://claude.ai/artifact/9Rd6KKr62DaThyHfCjrNZb
- Feasibility study for the video app (₹0): https://claude.ai/artifact/9zZc5vqYHvqG7PXT8W79KN
- Private GitHub repo: amalvanathaiyan/merry-farms-youtube.

## Decided

- One shoot feeds both channels; each video is built twice with its own opening, ending and watermark.
- The app is a **separate PWA on the laptop** (not part of Farm For You): clips copied to a laptop folder, picked in
  the app, edited and output on the same laptop, published to YouTube from it (upload, schedule, pause, delete).
- **LOCKED (15 Nov 2026): clips travel by a shared Google Drive folder.** All in the **Merry Farms Google account** (decided 15 Nov 2026): Joy adds
  that account to the Drive app on her phone and uploads the day's clips (Wi-Fi, original quality) into `Merry-Farms-Clips/dayNN`;
  Google Drive for desktop on the laptop, signed in to the same account, syncs it; the app sorts clips by recording time
  (no renaming) and clears each day's clips from Drive and its Trash after copying, to stay under the free 15 GB.
- **Video upload (15 Nov 2026):** the Google Cloud project for the YouTube API is owned by the Merry Farms Google account.
- **Voice-over (15 Nov 2026):** Joy only films; nobody speaks on camera. The Tamil lines in each day's script are added as an AI voice-over by our tool (edge-tts) during editing; the owner fills the [bracketed] facts first. Family moments may keep the family's own voices.
- Admin sign-in for the owner and Joy (separate logins recommended); YouTube connected once per channel; tokens
  encrypted on the laptop, never in git; Google Cloud project in "In production".

## Next

1. **Openings and endings: BUILT 15 Nov 2026** (`tools/build_animations.cjs`, needs puppeteer-core in `resources/node`; HTML sources in each channel's `animations/`, MP4s rebuilt from them; silent for now, sounds to add). Planned in `docs/animations.md` (ending words for both: நன்றி! / Thanks for watching / See you next time). Merry Farms tagline: எங்கள் பண்ணைப் பயணம் · Our farm journey (banner rebuilt 15 Nov 2026).
2. One command that turns a clips folder + script into both finished videos, Shorts and thumbnails.
3. The laptop PWA, then publishing through the YouTube Data API.

## Waiting on people

- Google Drive setup for clips: **working 16 Nov 2026**. Laptop path `G:\My Drive\Merry-Farms-Clips`. First upload (`20261116/feeder_set_up_20261116.mp4`) arrived but is **not original quality** (480×1040, ~1 Mbps, no recording time in the file), so it was likely shared through another app. Joy must upload from the Drive app's **+ → Upload**, picking clips from the camera folder, without renaming. Day folders may be named by date (`20261116`) or `dayNN`.

- Merry Farms channel: upload art, watermark, Managers, phone verification (steps in the feasibility study).
- Upload the NivaJoyNithin art in YouTube Studio.
- Decisions in the feasibility study: who approves videos.
