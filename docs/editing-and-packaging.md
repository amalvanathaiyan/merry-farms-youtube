# Editing, crisp quality and YouTube packaging (plan)

Planned 16 Nov 2026, from the owner's requests: long videos trimmed and made crisp; a rich editor; thumbnails,
openings, endings, footer, descriptions and promotion keywords for every video. Everything here is free and runs on
the laptop (ffmpeg); Claude stays optional. Builds on `docs/app-plan.md`.

## Build order

1. **Long footage: automatic trim and crisp picture and sound** (below). Biggest gain in quality for no effort.
2. **YouTube packaging**: thumbnail choices, a short hook before the opening, a name strap, descriptions with chapters
   and the copyright footer, tags and hashtags, playlists.
3. **The rich editor**: its own full screen in the app.
4. **Publishing (phase 4)**: upload and schedule on both channels, following the Upload list.
5. **Tamil** for the whole app.

## 1. Long footage: trim it tight, make it crisp

A 10-minute clip of chicks eating has maybe 40 good seconds. The laptop already measures every second of every clip
(movement, brightness, scene changes, speech: `tools/analyse.py`). From that, without AI:

**Trim (automatic, then adjustable in the editor)**

- Drop: dark seconds, shaky seconds, long still stretches (little movement for over 3 s), the first and last second
  of a clip (hand on the button).
- Keep: scenes with movement; whole stretches where someone speaks (family moments on NivaJoyNithin).
- Fit a **target length** chosen per video (default: long video 3–5 minutes, Short 30–45 s): the best-scoring pieces
  in recording order, each 3–12 s, joined with a 0.2 s cross-fade so cuts feel smooth.
- Long slow stretches that tell the story (feeders filling up) can be **sped up 2–4×** instead of cut.
- The result appears in the editor as pieces, which you can move, lengthen or remove.

**Crisp picture**

| Problem | Fix (ffmpeg) |
|---|---|
| Hand shake | two-pass stabilising (`vidstabdetect` + `vidstabtransform`), slight zoom to hide the edges |
| Grain in the dim brooder light | gentle noise reduction (`hqdn3d`) |
| Soft phone focus | light sharpening (`cas` / `unsharp`) |
| Dark or flat colours | automatic brightness and contrast lift for clips the analysis marks dark |
| Low-resolution clips (shared through WhatsApp) | careful upscaling (lanczos) plus the warning in Drive |
| YouTube re-compresses | export at high quality (CRF 18); long videos upscaled to 1440p so YouTube uses its better codec (VP9) |

Each fix is applied only where the analysis says it is needed, with a switch per video ("Make crisp": on by default).

**Crisp sound**

- Remove steady background noise (fans, wind) with `afftdn`.
- **Duck** the clip's sound under the voice-over automatically (`sidechaincompress`), so the voice is clear and the
  farm sounds come back between lines.
- Loudness levelled to YouTube's −14 LUFS (done).

## 2. YouTube packaging for every video

| Part | Plan |
|---|---|
| **Thumbnail** (long videos) | Three choices made automatically from the sharpest, brightest frames with movement; channel frame, big Tamil title (up to 4 words), English line, a "நாள் 10 · Day 10" badge. Pick one in Details. Shorts use a frame chosen from the video. |
| **Hook** | Long videos start with the best 2–3 s of the video (before the 3 s opening), because viewers decide in the first seconds. Shorts start straight on the best moment. |
| **Opening and ending** | Built (3 s opening, 10 s ending with room for end screens, 1 s Shorts badge). End-screen buttons are set once in YouTube Studio and copied to each video there (the API cannot set them). |
| **Footer on the video** | A name strap for 3 s at the start ("Merry Farms · நாள் 10"), and the small © Merry Frames mark throughout (done). |
| **Description** | Per channel, from a template: a hook line (Tamil + English), 2–3 lines about the day, **chapters** (timestamps made from the pieces when a long video has 3+ pieces of 10 s+), the other channel and the playlist, 3 hashtags, then the footer "© <year> Merry Frames. All rights reserved. Please do not re-upload." |
| **Keywords** | Tags from three lists, edited in the app: channel words (Merry Farms, Tamil farm vlog …), topic words chosen by what the clips show (brooder, feeding, vaccination, weighing …), and the batch and day. Kept under YouTube's 500 characters. Hashtags: #MerryFarms #கோழிவளர்ப்பு, plus #Shorts on Shorts. |
| **Playlists** | Each video added to its batch playlist on both channels ("Batch 1: Sonali chicks"). |
| **Timing** | The Upload list's dates and times (done); "one a day" by default. |

All of this is filled in without AI from the templates and the shooting plan; "Suggest" (Claude) can improve the
hook line, titles and description when you ask.

## 3. The rich editor (its own screen)

- **Clip previews on the phone**: the laptop makes a small 360p copy of each clip (about 1 MB per 20 s), so the editor
  can play the real clip, not only the finished video.
- **Timeline** of the pieces, sized by length, for the long video and the Short; drag to reorder; split a piece at the
  play head; duplicate; remove.
- **Trim by watching**: play a clip, tap "Start here" / "End here".
- **Hear a line before building**: the laptop voices one line in seconds.
- **Text on screen** for a piece (a title or a label), **speed** per piece (0.5×–4×), **channel** per piece (both,
  Merry Farms only, NivaJoyNithin only).
- **Music** from the YouTube Audio Library (free; downloaded once into the channel's `sounds/` folder) under the voice,
  ducked automatically.
- **Thumbnail picker** and the **crisp switches** in the same screen.
- Undo, and every build kept as a version to compare.

## Protecting the work (done or ongoing)

© mark on every video; copyright footer in descriptions; original clips kept (Drive, then the archive) as proof of
authorship; YouTube's removal request and Copyright Match tool for re-uploads; only own footage, YouTube Audio Library
music, licensed voices and fonts. Before relying on the name "Merry Frames" commercially, check that nobody else
already uses it for videos.
