# Merry Farms YouTube

Scripts, subtitles, descriptions and tools for the Merry Farms YouTube channel. Everything here is free.
Video and audio stay out of git (see `.gitignore`); back up `episodes/*/raw/` to Google Drive or a drive.

## Folders

| Folder | What's in it |
|---|---|
| `episodes/<date>-<name>/` | one video: `script.ta.txt`, subtitles (`*.srt`), `youtube.md` (title, description, tags) |
| `episodes/<…>/raw/` | your phone clips (not in git) |
| `episodes/<…>/out/` | finished videos (not in git) |
| `brand/` | Merry Egg art and the Baloo Thambi 2 font. The art is built in the app repo: `../MerryFarms/scripts/art/youtube/build.cjs` |
| `tools/` | the scripts below |
| `resources/` | portable ffmpeg, Python with faster-whisper and edge-tts, speech models (not in git) |

## Tools

Run from this folder. `PY` means `resources/python/Scripts/python.exe`.

| Do this | Command |
|---|---|
| AI voice-over + subtitles from a script | `PY tools/voice.py episodes/<…>/script.ta.txt --voice pallavi` (or `valluvar`; `--rate=-10%` is calmer) |
| Subtitles from your own speech | `PY tools/subtitles.py episodes/<…>/raw/clip.mp4 --lang ta` (`--model large-v3` for the best Tamil) |
| A video from one picture + voice | `PY tools/still_video.py brand/banner-2560x1440.png voice.mp3 voice.srt out/video.mp4` |

Tamil subtitles go through ASS with libass "complex" shaping; plain `subtitles=` draws Tamil vowel signs in the
wrong place.

## Set up `resources/` again (new laptop)

1. ffmpeg: download `ffmpeg-n8.1-latest-win64-gpl-8.1.zip` from github.com/BtbN/FFmpeg-Builds/releases and put
   the `bin/*.exe` files in `resources/ffmpeg/`.
2. `python -m venv resources/python`, then `resources/python/Scripts/python -m pip install faster-whisper edge-tts`.
3. Speech models download into `resources/models/` on first use.

## Notes

- edge-tts uses Microsoft Edge's read-aloud voices (Tamil: Pallavi, Valluvar). Fine for trying out; check the
  terms before the channel relies on it. AI4Bharat's open Tamil voices are the fully open alternative.
- CapCut is banned in India. For editing by hand use Clipchamp (built into Windows 11) or free Canva.
- Free music: YouTube Studio → Audio Library.
