# Merry Farms YouTube

Start with `STATUS.md` (where things stand, what is next).

Scripts, subtitles, descriptions and tools for the Merry Farms YouTube channel. Everything here is free.
Video and audio stay out of git (see `.gitignore`); back up `episodes/*/raw/` to Google Drive or a drive.

## Folders

One shoot feeds both channels: the raw clips live once in `episodes/`, and each channel keeps its own media.

| Folder | What's in it |
|---|---|
| `episodes/<date>-<name>/` | one shoot: `script.ta.txt`, subtitles (`*.srt`), `youtube.md` (titles and descriptions for both channels) |
| `episodes/<…>/raw/` | the phone clips (not in git) |
| `MerryFarms/` | Merry Farms media: `brand/` (picture, banner, watermark), `animations/` (opening, ending), `sounds/`, `thumbnails/`, `videos/` (finished videos, not in git) |
| `NivaJoyNithin/` | the family channel's media, same folders. `brand/BRAND.md` holds its locked design |
| `shared/fonts/` | Baloo Thambi 2, used by both channels |
| `tools/` | the scripts below |
| `web/` | the app (PWA) for phones; see `web/README.md` |
| `resources/` | portable ffmpeg, Python with faster-whisper and edge-tts, speech models (not in git) |

Merry Farms' brand art is built in the app repo (`../MerryFarms/scripts/art/youtube/build.cjs`) and copied into
`MerryFarms/brand/` and `MerryFarms/thumbnails/`.

## Tools

Run from this folder. `PY` means `resources/python/Scripts/python.exe`.

| Do this | Command |
|---|---|
| **Both channels' videos, Shorts, subtitles, thumbnails from an edit file** | `PY tools/make_video.py episodes/<…>/edit.json` (`--preview` adds small 720p copies; `--only short`). The edit file's format is at the top of the script |
| Laptop worker (jobs from the app) | `PY tools/worker.py setup`, then `PY tools/worker.py run` (`once`, `status`, `job <episode> <type>` for testing) |
| Check every clip in Merry-Farms-Clips | `PY tools/clips.py` |
| Look at one clip (scenes, movement, dark, speech, pictures) | `PY tools/analyse.py drive:<day>/<file> [pictures_folder]` |
| AI voice-over + subtitles from a script | `PY tools/voice.py episodes/<…>/script.ta.txt --voice pallavi` (or `valluvar`; `--rate=-10%` is calmer) |
| Subtitles from your own speech | `PY tools/subtitles.py episodes/<…>/raw/clip.mp4 --lang ta` (`--model large-v3` for the best Tamil) |
| Openings and endings (both channels) | `node tools/build_animations.cjs` (or one: `mf-opening`, `njn-ending` …) |
| A video from one picture + voice | `PY tools/still_video.py MerryFarms/brand/banner-2560x1440.png voice.mp3 voice.srt MerryFarms/videos/video.mp4` |

Tamil subtitles go through ASS with libass "complex" shaping; plain `subtitles=` draws Tamil vowel signs in the
wrong place.

## Set up a laptop

One step (installs everything free, sets up the worker, starts it at every sign-in):
`powershell -ExecutionPolicy Bypass -File tools\setup-laptop.ps1` (`-NoWorker` for the tools only). By hand:

1. ffmpeg: download `ffmpeg-n8.1-latest-win64-gpl-8.1.zip` from github.com/BtbN/FFmpeg-Builds/releases and put
   the `bin/*.exe` files in `resources/ffmpeg/`.
2. `python -m venv resources/python`, then `resources/python/Scripts/python -m pip install faster-whisper edge-tts`.
3. Speech models download into `resources/models/` on first use.
4. `cd resources/node`, `npm init -y`, `npm install puppeteer-core@23.11.1` (drives Chrome for the animations).
5. Optional, My voice and cut-out thumbnails (about 3.5 GB): `resources/python/Scripts/python tools/setup_myvoice.py` (Applio 3.7.1, SAM 2 and their own
   Python in `resources/rvc`; licences in `tools/myvoice.py`).

## Notes

- edge-tts uses Microsoft Edge's read-aloud voices (Tamil: Pallavi, Valluvar). Fine for trying out; check the
  terms before the channel relies on it. AI4Bharat's open Tamil voices are the fully open alternative.
- CapCut is banned in India. For editing by hand use Clipchamp (built into Windows 11) or free Canva.
- Free music: YouTube Studio → Audio Library.
