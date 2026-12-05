"""Build an episode's videos from its edit file: both channels' long videos and Shorts, subtitles and thumbnails.

    resources/python/Scripts/python tools/make_video.py episodes/<id>/edit.json [--preview] [--only short]

The edit file (`edit.json`, see docs/app-plan.md) says which clips, where each is trimmed, and the Tamil voice-over
line for each. Everything else comes from the channels' folders: opening, ending, Shorts badge, thumbnail frame.

{
  "title": {"ta": "தீவனத் தட்டுகள் தயார்!", "en": "Feeders are ready"},
  "voice": {"name": "pallavi", "rate": "+0%"},
  "long":  {"segments": [{"src": "drive:20261120/a.mp4", "in": 2, "out": 12,
                          "line": "இன்று குஞ்சுகளுக்கு ...", "clip_volume": 0.25}]},
  "short": {"segments": [ ...same shape... ]},
  "thumbnail": {"segment": 0, "at": 3.0},
  "copyright": "© 2026 Merry Frames"
}

- `src`: `drive:<day>/<file>` is a clip in Merry-Farms-Clips, found on any laptop (tools/clips.py); a plain path
  is a file relative to the project folder or absolute.
- `long` (landscape, 1920×1080) and `short` (portrait, 1080×1920) are both optional.
- A clip filmed the other way round is placed on a blurred copy of itself instead of being cut off.
- `line` is optional. When the voice is longer than the clip, the clip's last picture is held until the voice ends.
- `clip_volume`: the clip's own sound under the voice (default 0.5 with a line and crisp on, dipping further while the
  voice speaks; 0.25 with crisp off; 1.0 without a line).
- `speed` (per segment, 0.25–4): slow motion or fast forward; the voice is never sped up.
- `text` (per segment): words on screen, top middle, for the first 4 s of the piece.
- `fix` (per segment): {"stabilize": true, "brighten": true}; set by the worker from the clip's analysis.
- `crisp` (default true): the clean-up above, light sharpening, background-noise removal and ducking; final videos at
  high quality (CRF 18); long videos exported at 1440p so YouTube shows them sharper.
- `thumbnail.at` is seconds into that segment of the long video (default: its middle).
- `day`: the batch day; drawn as a badge on the thumbnails and in the name strap ("நாள் 10").
- `hook` (default true): long videos start with the best 2.5 s before the opening; `strap`: the name strap text
  (default: day and Tamil title) for the first 3 s of the long video.
- per segment `label`: the chapter name (default: the first words of its line).
- `copyright`: a small mark on the whole video (top right on long videos, top left on Shorts); the worker fills it
  from the app's settings (default "© <year> Merry Frames").

Writes into episodes/<id>/out/: `<channel>-long.mp4`, `<channel>-short.mp4`, `long.srt`, `short.srt`, `long.en.srt`, `short.en.srt`
(for uploading as YouTube captions), `chapters.json`, `<channel>-thumbnail-1…3.png` (three choices) and
`<channel>-thumbnail.png` (the chosen one, `thumbnail.choice`); with --preview also small 720p copies for the app.
Voice-over lines are cached in out/work/, so changing one line only re-voices that line.
"""
import argparse
import hashlib
import html
import json
import re
import shutil
import subprocess
from pathlib import Path

import edge_tts

from clips import resolve
from common import FFPROBE, FONTS, ROOT, duration, ffmpeg, rel, srt_to_ass, subtitle_filter
from render import render

# The free Tamil voices (Microsoft Edge read-aloud, through edge-tts; no account needed)
VOICES = {"pallavi": "ta-IN-PallaviNeural", "valluvar": "ta-IN-ValluvarNeural",
          "saranya": "ta-LK-SaranyaNeural", "kumar": "ta-LK-KumarNeural",
          "kani": "ta-MY-KaniNeural", "surya": "ta-MY-SuryaNeural",
          "venba": "ta-SG-VenbaNeural", "anbu": "ta-SG-AnbuNeural",
          "neerja": "en-IN-NeerjaNeural", "prabhat": "en-IN-PrabhatNeural"}  # English, for English versions
LANG = "ta"  # the video's language (edit["lang"]: "en" for an English version), set in main()


def load_channels(only: list[str] | None = None) -> dict[str, dict]:
    """The channels to build for (channels.json, tools/channels.py): all, or the ones the video is for."""
    import channels
    import os
    # a studio's channels get only the art Merry Frames gave them (tools/artlib.py; the worker downloads it and names
    # each channel's folder in MF_ART_DIRS); a channel given none has no opening, ending, logo or frames
    given = json.loads(os.environ["MF_ART_DIRS"]) if os.environ.get("MF_ART_DIRS") else None
    out = {}
    for c in channels.load():
        if only and c["id"] not in only:
            continue
        if given is None:
            folder = ROOT / c["folder"]
        else:
            folder = Path(given[c["id"]]) if c["id"] in given else ROOT / "resources" / "no-art"
        out[c["id"]] = {"dir": folder, "name": c["name"], **c["colors"]}
    return out


CHANNELS: dict[str, dict] = {}  # filled in main()
# how loud each sound track is in the whole video (edit.json "mix"; 1 = as the app sets it, 0 = off, up to 2)
MIX = {"original": 1.0, "voice": 1.0, "recorded": 1.0, "music": 1.0}


def voice_source(seg: dict) -> str:
    """Which voice a piece uses: "recorded" (a voice recorded in the app), "app" (the Tamil voice made from the
    line) or "none". Default: the recording if there is one, else the app voice if there is a line."""
    want = seg.get("voice_src")
    has_rec = bool(seg.get("rec_path")) and Path(seg["rec_path"]).exists()
    if want == "none":
        return "none"
    if want == "recorded" or (want is None and has_rec):
        return "recorded" if has_rec else ("app" if (seg.get("line") or "").strip() else "none")
    return "app" if (seg.get("line") or "").strip() else "none"
SIZES = {"long": (1920, 1080), "short": (1080, 1920)}
FULL_SIZES = dict(SIZES)  # the text layout's units (SIZES shrinks for drafts)
VOICE_DELAY = 0.25  # seconds of clip before the voice starts
VOICE_TAIL = 0.4    # seconds of clip after the voice ends
TRANSITION_SECONDS = 0.6  # a crossfade, dip or slide between two pieces
ENDING_FADE = 0.3
# In-between files: fast and nearly lossless (they are encoded again)
ENC_V = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", "-r", "30"]
# Finished pieces: high quality, since YouTube compresses again. Every finished piece (hook, opening, body, ending,
# badge) uses exactly these settings, so they can be joined by copying instead of encoding again.
ENC_FINAL = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", "30",
             "-profile:v", "high", "-video_track_timescale", "15360"]
DRAFT = False  # --draft: quick 720p versions for checking in the app (set in main)
STEPS = [0, 0]  # steps done and in all, printed as "step n/total what" for the app's progress bar (worker.py)
KIND_NAME = {"long": "long video", "short": "Short"}


def step(what: str) -> None:
    STEPS[0] += 1
    print(f"step {min(STEPS[0], STEPS[1])}/{max(STEPS[1], 1)} {what}", flush=True)


def draft_mode() -> None:
    """Drafts: everything at 720p, the fastest encoder settings, no two-pass steadying. About 4× faster; the full
    quality is made once, when the video is marked ready."""
    global DRAFT, ENC_V, ENC_FINAL
    DRAFT = True
    SIZES.update({"long": (1280, 720), "short": (720, 1280)})
    ENC_V = ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30"]
    ENC_FINAL = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p", "-r", "30",
                 "-profile:v", "high", "-video_track_timescale", "15360"]
CACHE = ROOT / "resources" / "cache"  # openings, endings and badges prepared at the finished settings


def final_size(kind: str, crisp: bool) -> tuple[int, int]:
    """Long videos are finished at 1440p when crisp (YouTube then uses its sharper codec); Shorts at 1080×1920."""
    return (2560, 1440) if kind == "long" and crisp and not DRAFT else SIZES[kind]


def finished(src: Path, out: Path, w: int, h: int, fade_in: bool = False) -> Path:
    """A piece encoded at the finished settings (same size, frame rate, codec and sound as every other piece)."""
    vf = f"fps=30,scale={w}:{h}:flags=lanczos,setsar=1,format=yuv420p" + (",fade=in:st=0:d=0.3" if fade_in else "")
    af = "aresample=48000,aformat=channel_layouts=stereo" + (",afade=in:st=0:d=0.3" if fade_in else "")
    ffmpeg("-i", rel(src), "-vf", vf, "-af", af, *ENC_FINAL, *ENC_A, rel(out))
    return out


def cached(ch_dir: Path, name: str, w: int, h: int, fade_in: bool = False, fit: bool = False) -> Path:
    """The channel's opening, ending or badge at the finished settings, made once and reused (remade when the
    animation or its sound changes). Its sound: <channel>/sounds/<name>.wav (tools/sounds.py) when there, laid
    under the picture; else the animation's own. fit: an animation of the other shape (the landscape opening or
    ending in an upright Short) is shown whole, unstretched, over a blurred and darkened copy of itself filling the
    frame; the art itself is not changed."""
    src = ch_dir / "animations" / f"{name}.mp4"
    snd = ch_dir / "sounds" / f"{name}.wav"
    # named by the folder's whole path too: two studios' channels with the same id must never share an opening
    where = hashlib.sha1(str(ch_dir.resolve()).encode()).hexdigest()[:8]
    out = CACHE / f"{ch_dir.name}-{where}-{name}-{w}x{h}{'-fit' if fit else ''}.mp4"
    newest = max(src.stat().st_mtime, snd.stat().st_mtime if snd.exists() else 0)
    if not out.exists() or out.stat().st_mtime < newest:
        CACHE.mkdir(parents=True, exist_ok=True)
        fade = ",fade=in:st=0:d=0.3" if fade_in else ""
        if fit:
            vf = (f"[0:v]fps=30,split[a][b];[a]scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},"
                  f"gblur=sigma=30,eq=brightness=-0.12[bg];[b]scale={w}:{h}:force_original_aspect_ratio=decrease:flags=lanczos[fg];"
                  f"[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p{fade}[v]")
        else:
            vf = f"[0:v]fps=30,scale={w}:{h}:flags=lanczos,setsar=1,format=yuv420p{fade}[v]"
        a_in = "1:a" if snd.exists() else "0:a"  # the made sound, padded or cut to the animation's length
        af = f"[{a_in}]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:{duration(src):.3f}" + \
            (",afade=in:st=0:d=0.3" if fade_in else "") + "[a]"
        ffmpeg("-i", rel(src), *(["-i", rel(snd)] if snd.exists() else []), "-filter_complex", f"{vf};{af}",
               "-map", "[v]", "-map", "[a]", *ENC_FINAL, *ENC_A, rel(out))
    return out


def join(parts: list[Path], out: Path, work: Path) -> None:
    """Join finished pieces by copying (no encoding, a few seconds)."""
    lst = work / f"{out.stem}-join.txt"
    # ffmpeg's list quotes each path in '…'; an apostrophe inside (as in "Amal's Space") is written '\''
    quoted = [p.resolve().as_posix().replace("'", "'\\''") for p in parts]
    lst.write_text("".join(f"file '{q}'\n" for q in quoted), encoding="utf-8")
    ffmpeg("-f", "concat", "-safe", "0", "-i", rel(lst), "-c", "copy", "-movflags", "+faststart", rel(out))
ENC_A = ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2"]


def source(src: str) -> Path:
    p = resolve(src)
    return p if p.is_absolute() else ROOT / p


def has_audio(p: Path) -> bool:
    out = subprocess.run([FFPROBE, "-v", "error", "-select_streams", "a", "-show_entries", "stream=index",
                          "-of", "csv=p=0", str(p)], capture_output=True, text=True, check=True)
    return bool(out.stdout.strip())


def video_size(p: Path) -> tuple[int, int]:
    """Displayed size, after the phone's rotation flag."""
    out = subprocess.run([FFPROBE, "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=width,height:stream_side_data=rotation", "-of", "json", str(p)],
                         capture_output=True, text=True, check=True)
    s = json.loads(out.stdout)["streams"][0]
    w, h = s["width"], s["height"]
    rot = next((abs(int(d.get("rotation", 0))) for d in s.get("side_data_list", []) if "rotation" in d), 0)
    return (h, w) if rot in (90, 270) else (w, h)


def voice_line(text: str, voice: dict, work: Path) -> tuple[Path, float]:
    name = VOICES.get(voice.get("name", "pallavi"), voice.get("name"))
    rate = voice.get("rate", "+0%")
    key = hashlib.sha1(f"{name}|{rate}|{text}".encode()).hexdigest()[:12]
    mp3 = work / f"voice-{key}.mp3"
    if not mp3.exists():
        edge_tts.Communicate(text, name, rate=rate).save_sync(str(mp3))
    return mp3, duration(mp3)


def fit_filter(src_wh: tuple[int, int], w: int, h: int, pre: str = "", fill: bool = False, follow_x: str = "") -> str:
    """Fill the frame; a clip filmed the other way round sits on a blurred, enlarged copy of itself. `pre` is a chain
    of clean-up filters (stabilise, brighten …) applied to the clip first. Lanczos keeps upscaled clips sharper."""
    same_way = fill or (src_wh[0] >= src_wh[1]) == (w >= h)  # fill: crop the middle instead of blurred sides
    cover = f"scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos,crop={w}:{h}"
    if follow_x:  # auto-framing (tools/follow.py): the upright window follows the action across the sideways picture
        cover = f"scale=-2:{h}:flags=lanczos,crop={w}:{h}:x={follow_x}:y=0"
    head = f"[0:v]{pre}," if pre else "[0:v]"
    if same_way:
        return f"{head}{cover},setsar=1[v0]"
    small = f"scale={w // 8}:{h // 8}:force_original_aspect_ratio=increase,crop={w // 8}:{h // 8},boxblur=6:2,scale={w}:{h}"
    return (f"{head}split[a][b];[a]{small},eq=brightness=-0.08[bg];"
            f"[b]scale={w}:{h}:force_original_aspect_ratio=decrease:flags=lanczos[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[v0]")


def atempo(speed: float) -> str:
    """atempo takes 0.5–2 per step; chain steps for other speeds."""
    steps, s = [], speed
    while s > 2:
        steps.append("atempo=2")
        s /= 2
    while s < 0.5:
        steps.append("atempo=0.5")
        s /= 0.5
    steps.append(f"atempo={s:.4f}")
    return ",".join(steps)


def stabilise(src: Path, t_in: float, span: float, work: Path, i: int, kind: str) -> str:
    """First pass of vidstab: measure the shake of this piece; returns the transform filter for the second pass."""
    trf = work / f"{kind}-seg{i:02}.trf"
    ffmpeg("-ss", f"{t_in:.3f}", "-t", f"{span:.3f}", "-i", str(src), "-vf",
           f"vidstabdetect=shakiness=6:accuracy=12:result={rel(trf)}", "-an", "-f", "null", "-")
    return f"vidstabtransform=input={rel(trf)}:smoothing=14:optzoom=1:zoomspeed=0.2:interpol=bicubic"


def build_segment(i: int, seg: dict, kind: str, voice: dict, work: Path, crisp: bool = True) -> tuple[Path, float, float | None]:
    """One clip, trimmed, cleaned up, sized, at its speed, with its voice line mixed in.
    Returns (file, length, voice length or None).

    seg["fix"] (set by the worker from the clip's analysis, only when crisp is on): stabilize (shaky), brighten
    (dark: lift + gentle noise reduction). Crisp also sharpens lightly, cleans steady background noise, and lowers
    the clip's sound under the voice-over (ducking) instead of keeping it low all the time."""
    w, h = SIZES[kind]
    src = source(seg["src"])
    t_in, t_out = float(seg.get("in", 0)), float(seg.get("out", duration(src)))
    span = t_out - t_in
    speed = max(0.25, min(4.0, float(seg.get("speed", 1) or 1)))
    shown = span / speed  # how long the piece lasts on screen
    photo = src.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
    use = voice_source(seg)
    line = (seg.get("line") or "").strip() if use != "none" else ""
    fix = seg.get("fix", {}) if crisp else {}
    vlen = None
    length = shown
    inputs = (["-loop", "1", "-framerate", "30", "-t", f"{span:.3f}", "-i", str(src)] if photo
              else ["-ss", f"{t_in:.3f}", "-t", f"{span:.3f}", "-i", str(src)])
    if photo:
        speed, shown, fix = 1.0, span, {}  # a photo is simply shown for its length
        length = shown
    voice_gain = MIX["voice"]
    clean_voice = ""
    vd = voice_at(seg)
    if use == "recorded":
        rec = Path(seg.get("mine_path") or seg["rec_path"])  # mine_path: the recording turned into your voice
        vlen = duration(rec)
        length = max(shown, vd + vlen + VOICE_TAIL)
        inputs += ["-i", str(rec)]
        voice_gain = MIX["recorded"]
        # a phone recording, cleaned: rumble and hiss off, room noise down, the silence before the first word trimmed
        # (so the voice starts on time), sharp "s" sounds softened, the level evened
        clean_voice = (",highpass=f=80,lowpass=f=12000,afftdn=nf=-25,"
                       "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.1,deesser,dynaudnorm=f=200:g=11")
        line = line or " "  # mixed like a voice line; its subtitles come from the written line, if any
        seg["_voice_file"] = str(rec)
        seg["_voice_clean"] = clean_voice.lstrip(",")  # word timing listens to it as it will sound (start trimmed)
    elif line:
        if seg.get("mine_path") and Path(seg["mine_path"]).exists():  # the app voice line turned into your voice
            mp3 = Path(seg["mine_path"])
            vlen = duration(mp3)
            clean_voice = ",highpass=f=70,dynaudnorm=f=200:g=11"
        else:
            mp3, vlen = voice_line(line, voice, work)
        seg["_voice_file"] = str(mp3)
        length = max(shown, vd + vlen + VOICE_TAIL)
        inputs += ["-i", str(mp3)]
    freeze = max(0.0, min(10.0, float(seg.get("freeze", 0) or 0)))  # the last picture held a little longer
    length = max(length, shown + freeze)
    hold = max(0.0, length - shown)

    pre = []
    if fix.get("stabilize") and not DRAFT:  # the two-pass steadying only for the full-quality version
        pre.append(stabilise(src, t_in, span, work, i, kind))
    if fix.get("brighten"):
        pre += ["hqdn3d=2:2:6:6", "eq=brightness=0.06:contrast=1.08:saturation=1.12:gamma=1.12"]
    look = look_filter(seg.get("look"))
    if look:
        pre.append(look)
    if speed != 1:
        pre.append(f"setpts=PTS/{speed:.4f}")
    post = ",cas=0.35" if crisp else ""
    frames = max(1, int(round(shown * 30)))
    framing = zoom_filter(seg.get("zoom"), w, h, frames)
    if framing:  # the person's own framing: a crop, or a slow zoom / pan across the piece
        post = framing + post
    elif photo:  # a gentle slow zoom towards the middle, so a photo feels alive
        post = (f",scale={w * 2}:{h * 2},zoompan=z='1+0.06*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
                f":d=1:s={w}x{h}:fps=30") + post
    follow_x = ""
    src_wh = video_size(src)
    if (seg.get("frame") == "fill" and not photo and not seg.get("zoom") and seg.get("follow", True) is not False
            and w < h and src_wh[0] > src_wh[1]):  # a sideways clip in an upright Short, not framed by hand
        try:
            import follow
            keys = follow.track(src, t_in, span, *src_wh, cache=CACHE / "follow")
            follow_x = follow.crop_x(keys, speed) if keys else ""
        except Exception as e:  # never stops a build: the middle is used
            print("  auto-framing skipped:", e)
    fc = (fit_filter(src_wh, w, h, ",".join(pre), seg.get("frame") == "fill", follow_x) +
          f";[v0]fps=30{post},tpad=stop_mode=clone:stop_duration={hold:.3f}[v]")

    vol = float(seg.get("clip_volume", (0.5 if crisp else 0.25) if line else 1.0)) * MIX["original"]
    if not photo and has_audio(src):
        clean = ",afftdn=nf=-25" if crisp else ""
        tempo = f",{atempo(speed)}" if speed != 1 else ""
        fades = ""
        fi = max(0.0, min(5.0, float(seg.get("fade_in", 0) or 0)))
        fo = max(0.0, min(5.0, float(seg.get("fade_out", 0) or 0)))
        if fi:
            fades += f",afade=t=in:d={fi:.2f}"
        if fo:
            fades += f",afade=t=out:st={max(0.0, min(shown, length) - fo):.3f}:d={fo:.2f}"
        fc += f";[0:a]aresample=48000,aformat=channel_layouts=stereo{clean}{tempo},volume={vol}{fades},apad[ca]"
    else:
        fc += ";anullsrc=r=48000:cl=stereo[ca]"
    if line:
        ms = int(vd * 1000)
        fc += f";[1:a]aresample=48000,aformat=channel_layouts=stereo{clean_voice},volume={voice_gain},adelay={ms}|{ms},apad[va]"
        if crisp:  # the clip's sound dips while the voice speaks and comes back between lines
            fc += (";[va]asplit[vk][vm];[ca][vk]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=350[duck]"
                   ";[duck][vm]amix=inputs=2:normalize=0:duration=longest[a]")
        else:
            fc += ";[ca][va]amix=inputs=2:normalize=0:duration=longest[a]"
    else:
        fc += ";[ca]anull[a]"
    out = work / f"{kind}-seg{i:02}.mp4"
    ffmpeg(*inputs, "-filter_complex", fc, "-map", "[v]", "-map", "[a]", "-t", f"{length:.3f}", *ENC_V, *ENC_A, rel(out))
    return out, duration(out), vlen


def voice_at(seg: dict) -> float:
    """When the piece's voice starts, in seconds from the piece's start (seg["voice_at"], default VOICE_DELAY)."""
    v = seg.get("voice_at")
    return VOICE_DELAY if v is None else max(0.0, min(60.0, float(v)))


def music_sections(segs: list[dict], starts: list[float], lengths: list[float], music: dict | None) -> list[list]:
    """[path, start, end] of each stretch of music: a piece's own track (seg["music"] = a track, with music_path set by
    the worker), none (seg["music"] = ""), or the video's track (no seg["music"]). Pieces in a row with the same track
    play it on, without starting again."""
    main = (music or {}).get("path")
    out: list[list] = []
    for seg, a, n in zip(segs, starts, lengths):
        m = seg.get("music")
        path = main if m is None else (seg.get("music_path") if m else None)
        if path and not Path(path).exists():
            path = None
        if out and out[-1][0] == path and a - out[-1][2] < 0.7:
            out[-1][2] = max(out[-1][2], a + n)
        else:
            out.append([path, a, a + n])
    return [x for x in out if x[0]]


def look_filter(look: dict | None) -> str:
    """The piece's colour (seg["look"], each −1…1): bright, contrast, sat (−1 = black and white), warm (− cooler)."""
    if not look:
        return ""
    b, c, s, w = (max(-1.0, min(1.0, float(look.get(k, 0) or 0))) for k in ("bright", "contrast", "sat", "warm"))
    parts = []
    if b or c or s:
        parts.append(f"eq=brightness={b * 0.15:.3f}:contrast={1 + c * 0.4:.3f}:saturation={max(0.0, 1 + s):.3f}")
    if w:
        parts.append(f"colorbalance=rm={w * 0.10:.3f}:bm={-w * 0.10:.3f}:rh={w * 0.06:.3f}:bh={-w * 0.06:.3f}")
    return ",".join(parts)


def framing(z: dict | None) -> dict:
    """A framing {s: 1…3 zoom, x, y: the middle of what is shown, 0…1 of the frame}."""
    z = z or {}
    return {"s": max(1.0, min(3.0, float(z.get("s", 1) or 1))), "x": max(0.0, min(1.0, float(z.get("x", 0.5)))),
            "y": max(0.0, min(1.0, float(z.get("y", 0.5))))}


def zoom_filter(zoom: dict | None, w: int, h: int, frames: int) -> str:
    """seg["zoom"] = {"from": framing, "to": framing}: a still crop when they are the same, else a slow zoom and pan
    from one to the other across the piece. The window never leaves the picture (the app's preview does the same)."""
    if not zoom:
        return ""
    a = framing(zoom.get("from"))
    b = framing(zoom.get("to") or zoom.get("from"))
    if a == b:
        if a["s"] <= 1.001:
            return ""
        cw, ch = int(w / a["s"]) // 2 * 2, int(h / a["s"]) // 2 * 2
        left = max(0, min(w - cw, int(a["x"] * w - cw / 2)))
        top = max(0, min(h - ch, int(a["y"] * h - ch / 2)))
        return f",crop={cw}:{ch}:{left}:{top},scale={w}:{h}:flags=lanczos"
    k = f"min(1,on/{max(1, frames - 1)})"
    z = f"({a['s']:.4f}+({b['s'] - a['s']:.4f})*{k})"
    x = f"max(0,min(iw-iw/zoom,({a['x']:.4f}+({b['x'] - a['x']:.4f})*{k})*iw-iw/zoom/2))"
    y = f"max(0,min(ih-ih/zoom,({a['y']:.4f}+({b['y'] - a['y']:.4f})*{k})*ih-ih/zoom/2))"
    return f",scale={w * 2}:{h * 2},zoompan=z='{z}':x='{x}':y='{y}':d=1:s={w}x{h}:fps=30"


def chunks(text: str, limit: int) -> list[str]:
    """Split a voice line into subtitle-sized pieces: sentence by sentence, each long sentence cut into pieces of
    about equal length (so no tiny leftover word shows on its own)."""
    out = []
    for sentence in (s for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s):
        words = sentence.split()
        n = -(-len(sentence) // limit)  # pieces needed
        target = len(sentence) / n
        cur = ""
        for wd in words:
            if cur and len(cur) + 1 + len(wd) / 2 > target:
                out.append(cur)
                cur = wd
            else:
                cur = f"{cur} {wd}".strip()
        out.append(cur)
    return out


def stamp(t: float) -> str:
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


def write_srt(cues: list[tuple[float, float, str]], path: Path) -> None:
    path.write_text("\n".join(f"{n}\n{stamp(a)} --> {stamp(b)}\n{t}\n" for n, (a, b, t) in enumerate(cues, 1)),
                    encoding="utf-8")


def add_mark(ass: Path, text: str, kind: str, seconds: float, w: int, h: int) -> None:
    """A small, semi-transparent ownership mark ("© Merry Frames") for the whole video, in the corner YouTube leaves
    free: top right on long videos (the channel watermark sits bottom right), top left on Shorts."""
    size = 30 if kind == "long" else 36
    align, ml, mr = (9, 0, 40) if kind == "long" else (7, 40, 0)
    style = (f"Style: Mark,Baloo Thambi 2,{size},&H55FFFFFF,&H55FFFFFF,&H90000000,&H00000000,1,0,0,0,100,100,0,0,1,1.5,0,"
             f"{align},{ml},{mr},{30 if kind == 'long' else 150},1\n")
    s = ass.read_text(encoding="utf-8")
    s = s.replace("\n[Events]", style + "\n[Events]", 1) if "Style: Mark" not in s else s
    hh, mm, ss = int(seconds // 3600), int(seconds // 60 % 60), seconds % 60
    s += f"Dialogue: 1,0:00:00.00,{hh}:{mm:02}:{ss:05.2f},Mark,,0,0,0,,{text}\n"
    ass.write_text(s, encoding="utf-8")


TEXT_STYLES = ("label", "title", "lower", "plain")
TEXT_PLACES = ("top", "middle", "bottom")


def text_items(seg: dict) -> list[dict]:
    """The texts on screen of a piece (seg["texts"]: text, style, pos, color, size, at, dur), or the older single
    seg["text"] (a label at the top for the first 4 s). dur 0 = to the end of the piece."""
    items = list(seg.get("texts") or [])
    if not items and (seg.get("text") or "").strip():
        items = [{"text": seg["text"], "style": "label", "pos": "top"}]
    out = []
    for x in items:
        text = (x.get("text") or "").strip()
        if not text:
            continue
        out.append({"text": text, "style": x.get("style") if x.get("style") in TEXT_STYLES else "label",
                    "pos": x.get("pos") if x.get("pos") in TEXT_PLACES else "top",
                    "color": "yellow" if x.get("color") == "yellow" else "white",
                    "size": x.get("size") if x.get("size") in ("s", "m", "l") else "m",
                    "at": max(0.0, float(x.get("at", 0.2) or 0)), "dur": max(0.0, float(x.get("dur", 4) if x.get("dur") is not None else 4))})
    return out


def add_captions(ass: Path, items: list[tuple[float, float, dict]], kind: str) -> None:
    """Texts on screen, each in its style and place:
    label  a bold line on a dark green box (the default);   title  big, outlined, pops in;
    lower  a name strap, bottom left on a box;               plain  like a subtitle, outlined.
    Top and bottom keep clear of YouTube's own buttons and of the subtitles."""
    long = kind == "long"
    s = ass.read_text(encoding="utf-8")
    events = []
    for a, b, it in items:
        scale = {"s": 0.8, "m": 1.0, "l": 1.3}[it["size"]]
        colour = "&H0000D7FF" if it["color"] == "yellow" else "&H00FFFFFF"
        st, pos = it["style"], it["pos"]
        if st == "lower":
            size, align, ml, mr, mv = (46 if long else 52), 1, (70 if long else 50), 0, (120 if long else 560)
            border, outline, back = 3, 18, "&HB0203038"
        else:
            size = {"label": 54, "title": 92, "plain": 52}[st] + (0 if long else 10)
            align = {"top": 8, "middle": 5, "bottom": 2}[pos]
            ml = mr = 60
            mv = {"top": 70 if long else 260, "middle": 0, "bottom": 170 if long else 560}[pos]
            border, outline, back = (3, 16, "&H90102A18") if st == "label" else (1, 5 if st == "title" else 3, "&H80000000")
        name = f"T_{st}_{pos}_{it['color']}_{it['size']}"
        if f"Style: {name}," not in s:
            style = (f"Style: {name},Baloo Thambi 2,{round(size * scale)},{colour},{colour},&H00000000,{back},1,0,0,0,"
                     f"100,100,0,0,{border},{outline},{2 if st == 'title' else 0},{align},{ml},{mr},{mv},1\n")
            s = s.replace("\n[Events]", style + "\n[Events]", 1)
        fx = {"title": r"{\fad(250,300)\fscx85\fscy85\t(0,260,\fscx100\fscy100)}", "label": r"{\fad(200,200)}",
              "lower": r"{\fad(250,300)}", "plain": r"{\fad(150,150)}"}[st]
        text = it["text"].replace("{", "(").replace("}", ")").replace("\n", r"\N")
        events.append(f"Dialogue: 3,{ts(a)},{ts(b)},{name},,0,0,0,,{fx}{text}\n")
    ass.write_text(s + "".join(events), encoding="utf-8")


def word_times(text: str, a: float, b: float, words: list | None = None) -> list[tuple[float, float, str]]:
    """Each word's time in a subtitle: the heard times when known (seg said "w"), else shared out by length (a long
    Tamil word takes longer to say), with a little weight per word for the pause between."""
    if words:
        return [(float(s), float(e), w) for s, e, w in words if w.strip()]
    parts = text.split()
    if not parts:
        return []
    weight = [len(w) + 2 for w in parts]
    total, t, out = sum(weight), a, []
    for w, n in zip(parts, weight):
        d = (b - a) * n / total
        out.append((t, t + d, w))
        t += d
    return out


def animate_captions(ass: Path, cues: list[tuple[float, float, str]], kind: str) -> None:
    """Word-by-word captions in place of the plain subtitles: a few words at a time (Shorts 3, long videos 5, fewer
    when the words are long), big and outlined; the word being said turns yellow and grows a little; each group pops
    in. A second line (English under Tamil) stays plain under it."""
    long = kind == "long"
    s = ass.read_text(encoding="utf-8")
    s = "".join(line for line in s.splitlines(True) if not line.startswith("Dialogue: 0,"))  # the plain subtitles
    size = 66 if long else 84
    mv = 70 if long else 470
    if "Style: Pop," not in s:
        style = (f"Style: Pop,Baloo Thambi 2,{size},&H00FFFFFF,&H00FFFFFF,&H00101010,&H90000000,1,0,0,0,100,100,0,0,"
                 f"1,{6 if not long else 5},2,2,60,60,{mv},1\n"
                 f"Style: PopEn,Baloo Thambi 2,{round(size * 0.62)},&H00F0F0F0,&H00F0F0F0,&H00101010,&H90000000,1,0,0,0,"
                 f"100,100,0,0,1,3,1,2,60,60,{mv - 6 - round(size * 0.7)},1\n")
        s = s.replace("\n[Events]", "\n" + style.rstrip("\n") + "\n[Events]", 1) if "\n[Events]" in s else s
    most_words, most_chars = (5, 30) if long else (3, 18)
    hi = r"{\c&H0000D7FF&\fscx112\fscy112}"
    events = []
    for a, b, text in cues:
        rows = [r.strip() for r in text.replace("\\N", "\n").split("\n") if r.strip()]
        if not rows:
            continue
        clean = lambda x: x.replace("{", "(").replace("}", ")")
        heard = WORDS.get((a, b, text))
        timed = [(s_, e_, clean(w_)) for s_, e_, w_ in heard] if heard else word_times(clean(rows[0]), a, b)
        groups, cur = [], []
        for wt in timed:
            if cur and (len(cur) >= most_words or sum(len(x[2]) + 1 for x in cur) + len(wt[2]) > most_chars):
                groups.append(cur)
                cur = []
            cur.append(wt)
        if cur:
            groups.append(cur)
        for g in groups:
            g_end = g[-1][1]
            plain_g = " ".join(w for _, _, w in g)
            for i, (ws, we, _) in enumerate(g):
                text_i = " ".join((hi + w + "{\\r}") if j == i else w for j, (_, _, w) in enumerate(g))
                pop = r"{\fad(60,0)\fscx92\fscy92\t(0,90,\fscx100\fscy100)}" if i == 0 else ""
                end = (max(g_end, b) if g is groups[-1] else g_end) if i == len(g) - 1 else we  # a cue's last words stay to its end
                events.append(f"Dialogue: 4,{ts(ws)},{ts(max(end, ws + 0.05))},Pop,,0,0,0,,{pop}{text_i}\n")
                nxt = g[i + 1][0] if i < len(g) - 1 else None
                if nxt is not None and nxt - we > 0.05:  # a pause between two words: the words stay, nothing lit
                    events.append(f"Dialogue: 4,{ts(we)},{ts(nxt)},Pop,,0,0,0,,{plain_g}\n")
        if len(rows) > 1:  # the English line, plain, under the Tamil words
            events.append(f"Dialogue: 4,{ts(a)},{ts(b)},PopEn,,0,0,0,,{clean(' '.join(rows[1:]))}\n")
    ass.write_text(s + "".join(events), encoding="utf-8")


def ts(t: float) -> str:
    return f"{int(t // 3600)}:{int(t // 60 % 60):02}:{t % 60:05.2f}"


def add_strap(ass: Path, text: str, w: int, h: int) -> None:
    """A name strap for the first seconds of the long video ("நாள் 10 · Feeders are ready"), bottom left."""
    style = (f"Style: Strap,Baloo Thambi 2,46,&H00FFFFFF,&H00FFFFFF,&H00000000,&HB0203038,1,0,0,0,100,100,0,0,3,18,0,"
             f"1,70,0,120,1\n")
    s = ass.read_text(encoding="utf-8")
    if "Style: Strap" not in s:
        s = s.replace("\n[Events]", style + "\n[Events]", 1)
    s += "Dialogue: 2,0:00:00.40,0:00:03.80,Strap,,0,0,0,,{\\fad(250,300)}" + text + "\n"
    ass.write_text(s, encoding="utf-8")


def music_volume(cues: list[tuple[float, float, str]], base: float, low: float) -> str:
    """A volume expression for the music: `base`, dropping to `low` while a voice line is spoken (lines closer
    than a second are treated as one, so the music does not bob up between sentences)."""
    spans: list[list[float]] = []
    for s, e, _ in cues:
        if spans and s - spans[-1][1] < 1.0:
            spans[-1][1] = e
        else:
            spans.append([s, e])
    if not spans:
        return f"{base}"
    inside = "+".join(f"between(t,{max(0, s - 0.3):.2f},{e + 0.4:.2f})" for s, e in spans)
    return f"if({inside},{low},{base})"


def build_body(kind: str, part: dict, voice: dict, out_dir: Path, work: Path, mark: str = "",
               crisp: bool = True, strap: str = "", music: dict | None = None,
               subs: dict | None = None) -> tuple[Path, list, list, list[float]]:
    # (the last pass encodes the body at the finished settings, so it is joined to openings and endings by copying)
    """All segments of one kind, joined, with subtitles burned in and the loudness levelled.
    Returns the body, its Tamil and English subtitles (seconds in the body) and where each piece starts in it.
    subs (settings.captions, tools/captions.py): spoken (what people say in the clips), english, burn."""
    subs = {"spoken": True, "english": True, "burn": "both", **(subs or {})}
    en_cues: list[tuple[float, float, str]] = []
    w, h = SIZES[kind]
    limit = 42 if kind == "long" else 26
    files, cues, t, starts, captions = [], [], 0.0, [], []
    spoken: list[tuple[float, float, str]] = []  # every stretch of voice (written or recorded), for the music dip
    segs = part["segments"]
    style = subs.get("style", "shorts")  # word by word: "shorts" (default), "both", or "plain"
    word_by_word = (subs["burn"] == "both" or (subs["burn"] == "shorts" and kind == "short")) and (
        style == "both" or (style == "shorts" and kind == "short"))
    # transitions (a piece's "transition": how it starts after the one before): cut (default), fade (crossfade),
    # black (dip through black), slide. With any of them, every boundary is blended (a cut becomes one frame).
    blended = any((s.get("transition") or "cut") != "cut" for s in segs[1:])
    overlaps, lengths = [], []
    for i, seg in enumerate(segs):
        f, length, vlen = build_segment(i, seg, kind, voice, work, crisp)
        step(f"{KIND_NAME[kind]}: piece {i + 1} of {len(segs)} made")
        files.append(f)
        d = 0.0
        if blended and i > 0:
            want = TRANSITION_SECONDS if (seg.get("transition") or "cut") != "cut" else 1 / 30
            d = round(max(1 / 30, min(want, lengths[-1] / 2, length / 2)), 3)
            t -= d
        overlaps.append(d)
        lengths.append(length)
        starts.append(t)
        for item in text_items(seg):
            a = t + min(item["at"], max(0.0, length - 0.5))
            b = t + length if not item["dur"] else min(t + length, a + item["dur"])
            captions.append((a, b, item))
        vd = voice_at(seg)
        if vlen:
            spoken.append((t + vd, t + vd + vlen, ""))
        if vlen and (seg.get("line") or "").strip():
            timed = spoken_words(seg, work, i, kind) if word_by_word else []
            if timed:
                spread_words(cues, seg["line"], [(t + vd + a, t + vd + b, w_) for a, b, w_ in timed], limit)
            else:
                spread(cues, seg["line"], t + vd, t + vd + vlen, limit)
            if subs["english"] and (seg.get("line_en") or "").strip():
                spread(en_cues, seg["line_en"], t + vd, t + vd + vlen, limit + 8)
        if subs["spoken"] and seg.get("said"):
            said_cues(seg, t, length, (t + vd, t + vd + vlen) if vlen else None,
                      cues, en_cues if subs["english"] else None, limit)
        t += length
    joined = work / f"{kind}-joined.mp4"
    if blended:
        xf = {"fade": "fade", "black": "fadeblack", "slide": "slideleft"}
        ins, fc, v, a = [], [], "[0:v]", "[0:a]"
        for f in files:
            ins += ["-i", rel(f)]
        for i in range(1, len(files)):
            how = xf.get(segs[i].get("transition") or "cut", "fade")
            fc.append(f"{v}[{i}:v]xfade=transition={how}:duration={overlaps[i]}:offset={starts[i]:.3f}[v{i}]")
            fc.append(f"{a}[{i}:a]acrossfade=d={overlaps[i]}:c1=tri:c2=tri[a{i}]")
            v, a = f"[v{i}]", f"[a{i}]"
        ffmpeg(*ins, "-filter_complex", ";".join(fc), "-map", v, "-map", a, *ENC_V, *ENC_A, rel(joined))
    else:
        lst = work / f"{kind}-list.txt"
        lst.write_text("".join(f"file '{f.name}'\n" for f in files), encoding="utf-8")
        ffmpeg("-f", "concat", "-safe", "0", "-i", rel(lst), "-c", "copy", rel(joined))
    cues.sort()
    en_cues.sort()
    burn = subs["burn"] == "both" or (subs["burn"] == "shorts" and kind == "short")
    srt = work / f"{kind}-burn.srt"  # what is burned into the picture
    write_srt(cues if burn else [], srt)
    body = work / f"{kind}-body.mp4"
    vf = "null"
    if (cues and burn) or mark or strap or captions:
        # in the full-size frame's units always: libass scales them to the frame, so a 720p draft looks like the final
        ass = srt_to_ass(srt, work / f"{kind}.ass", *FULL_SIZES[kind])
        style = subs.get("style", "shorts")  # word by word: "shorts" (default), "both", or "plain"
        if burn and cues and (style == "both" or (style == "shorts" and kind == "short")):
            animate_captions(ass, cues, kind)
        if captions:
            add_captions(ass, captions, kind)
        if mark:
            add_mark(ass, mark, kind, duration(joined), w, h)
        if strap and kind == "long":
            add_strap(ass, strap, w, h)
        vf = subtitle_filter(ass)
    fw, fh = final_size(kind, crisp)
    vf += f",scale={fw}:{fh}:flags=lanczos,setsar=1,format=yuv420p" if (fw, fh) != (w, h) else ",setsar=1,format=yuv420p"
    level = "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,aformat=channel_layouts=stereo"
    sections = music_sections(segs, starts, lengths, music)
    if sections:
        # background music: each section (pieces in a row with the same track) looped if short, faded in and out,
        # quieter under the voice; the sections laid over the clips' sound
        d = duration(joined)
        base = float((music or {}).get("volume", 0.14)) * MIX["music"]
        ins, parts = ["-i", rel(joined)], []
        for j, (path, a, b) in enumerate(sections):
            a, b = max(0.0, a), min(d, b)
            n = b - a
            ins += ["-stream_loop", "-1", "-i", rel(Path(path))]
            vol = music_volume([(x - a, y - a, "") for x, y, _ in spoken], base, round(base * 0.35, 3))
            fin = 1.5 if a < 0.1 else 1.0
            fout = 2.5 if b > d - 0.1 else 1.0
            ms = int(a * 1000)
            parts.append(f"[{j + 1}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:{n:.3f},asetpts=PTS-STARTPTS,"
                         f"volume='{vol}':eval=frame,afade=t=in:d={min(fin, n / 2):.2f},"
                         f"afade=t=out:st={max(0.0, n - min(fout, n / 2)):.3f}:d={min(fout, n / 2):.2f},adelay={ms}|{ms}[m{j}]")
        fc = (";".join(parts) + ";[0:a]aresample=48000,aformat=channel_layouts=stereo[c];[c]"
              + "".join(f"[m{j}]" for j in range(len(sections)))
              + f"amix=inputs={len(sections) + 1}:normalize=0:duration=first,{level}[a]")
        # the sound in its own pass: mixed together with the picture work in one run, ffmpeg dropped seconds of sound
        mixed = work / f"{kind}-mix.wav"
        ffmpeg(*ins, "-filter_complex", fc, "-map", "[a]", "-t", f"{d:.3f}", "-c:a", "pcm_s16le", rel(mixed))
        ffmpeg("-i", rel(joined), "-i", rel(mixed), "-vf", vf, "-map", "0:v", "-map", "1:a", "-t", f"{d:.3f}",
               *ENC_FINAL, *ENC_A, rel(body))
    else:
        ffmpeg("-i", rel(joined), "-vf", vf, "-af", level, *ENC_FINAL, *ENC_A, rel(body))
    step(f"{KIND_NAME[kind]}: pieces joined, subtitles and sound done")
    return body, cues, en_cues, starts


WORDS: dict[tuple[float, float, str], list[tuple[float, float, str]]] = {}  # a cue's words with their heard times


def spoken_words(seg: dict, work: Path, i: int, kind: str) -> list[tuple[float, float, str]]:
    """The piece's written words with the times they are said in its voice (tools/wordtime.py), seconds from the
    voice's start; [] when not known (the caller shares the time out by length)."""
    path = seg.get("_voice_file")
    if not path or not Path(path).exists():
        return []
    try:
        import wordtime
        src = Path(path)
        if seg.get("_voice_clean"):  # a recording: listen to it as it will sound (the start trimmed by the clean-up)
            src = work / f"{kind}-voice{i:02}-clean.wav"
            ffmpeg("-i", str(path), "-af", seg["_voice_clean"], "-ac", "1", "-ar", "16000", rel(src))
        return wordtime.align(seg["line"].strip(), wordtime.heard(src, LANG))
    except Exception as e:  # never stops a build
        print("  word timing skipped:", e)
        return []


def spread_words(out: list, text: str, timed: list[tuple[float, float, str]], limit: int) -> None:
    """A line as subtitles in screen-sized pieces, each on screen from its first word to its last word (as said);
    the words' times are kept for the word-by-word captions (WORDS)."""
    pieces = chunks(text.strip(), limit)
    k = 0
    for n, p in enumerate(pieces):
        ws = timed[k:k + len(p.split())]
        k += len(p.split())
        if not ws:
            continue
        nxt = timed[k][0] if k < len(timed) else ws[-1][1]
        cue = (ws[0][0], max(ws[-1][1], min(nxt, ws[-1][1] + 0.4)), p)
        out.append(cue)
        WORDS[cue] = ws


def spread(out: list, text: str, a: float, b: float, limit: int) -> None:
    """A line as subtitles over a..b, in screen-sized pieces, each on screen for its share of the time."""
    pieces = chunks(text.strip(), limit)
    total = sum(len(p) for p in pieces) or 1
    span, start = b - a, a
    for p in pieces:
        end = start + span * len(p) / total
        out.append((start, end, p))
        start = end


def said_cues(seg: dict, t: float, length: float, voice: tuple[float, float] | None, ta: list, en: list | None,
              limit: int) -> None:
    """What people say in the clip (seg["said"], clip seconds) as subtitles at their place in the body. Not under a
    voice-over (the clip is quieter there and two subtitles would collide), not on a muted clip."""
    if float(seg.get("clip_volume", 1)) <= 0 or MIX["original"] <= 0:
        return
    t_in, t_out = float(seg.get("in", 0)), float(seg.get("out", 0))
    speed = max(0.25, min(4.0, float(seg.get("speed", 1) or 1)))
    for x in seg["said"]:
        s, e = max(t_in, float(x["s"])), min(t_out, float(x["e"]))
        if e - s < 0.3:
            continue
        a, b = t + (s - t_in) / speed, min(t + length, t + (e - t_in) / speed)
        if voice and a < voice[1] and b > voice[0]:
            continue
        if (x.get("ta") or "").strip():
            spread(ta, x["ta"], a, b, limit)
        if en is not None and (x.get("en") or "").strip():
            spread(en, x["en"], a, b, limit + 8)


def shifted(cues: list, by: float) -> list:
    return [(a + by, b + by, text) for a, b, text in cues]


NORM_V = "fps=30,scale={w}:{h},setsar=1,format=yuv420p,settb=AVTB"
NORM_A = "aresample=48000,aformat=channel_layouts=stereo"


def build_long(body: Path, ch: dict, out: Path, crisp: bool = True, hook: Path | None = None,
               work: Path | None = None, opening: bool = True, ending: bool = True) -> None:
    """[Hook: the best 2.5 s, so viewers stay] + opening + body + ending (fading in), joined by copying finished
    pieces. Crisp: finished at 1440p, so YouTube serves it with its sharper codec (VP9)."""
    w, h = final_size("long", crisp)
    anim = ch["dir"] / "animations"
    parts = ([hook] if hook else []) + ([cached(ch["dir"], "opening", w, h)] if opening and (anim / "opening.mp4").exists() else []) + \
        [body] + ([cached(ch["dir"], "ending", w, h, True)] if ending and (anim / "ending.mp4").exists() else [])
    join(parts, out, work or out.parent)


LOGO_CORNERS = {"tl", "tr", "bl", "br"}


def with_logo(body: Path, ch: dict, key: str, kind: str, crisp: bool, work: Path, logo: dict | None) -> Path:
    """The body with the channel's logo (<folder>/brand/watermark-150.png) in a corner, when the editor asks for it
    (edit["logo"] = {"on": true, "corner": "tl"|"tr"|"bl"|"br"}). Each channel gets its own logo, so this is one
    extra encode per channel. Default corner: top left on long videos (the © mark is top right), top right on Shorts
    (the © mark is top left), below the phone's status bar."""
    png = ch["dir"] / "brand" / "watermark-150.png"
    if not (logo and logo.get("on")) or not png.exists():
        return body
    corner = logo.get("corner") if logo.get("corner") in LOGO_CORNERS else ("tl" if kind == "long" else "tr")
    w, h = final_size(kind, crisp)
    size = round(w * (0.065 if kind == "long" else 0.11))
    mx = round(w * (0.025 if kind == "long" else 0.04))
    my_top = round(h * (0.04 if kind == "long" else 0.075))
    my_bottom = round(h * (0.06 if kind == "long" else 0.2))  # Shorts: above YouTube's buttons and the subtitles
    x = f"{mx}" if corner[1] == "l" else f"W-w-{mx}"
    y = f"{my_top}" if corner[0] == "t" else f"H-h-{my_bottom}"
    out = work / f"{kind}-body-{key}.mp4"
    fc = f"[1:v]scale={size}:-1,format=rgba,colorchannelmixer=aa=0.85[lg];[0:v][lg]overlay={x}:{y}:format=auto,format=yuv420p[v]"
    ffmpeg("-i", rel(body), "-i", rel(png), "-filter_complex", fc, "-map", "[v]", "-map", "0:a", *ENC_FINAL, "-c:a", "copy", rel(out))
    return out


def with_bands(body: Path, ch: dict, key: str, kind: str, crisp: bool, work: Path, bands: dict | None) -> Path:
    """The channel's frames (<folder>/frames/band-<kind>.png and bands.json, an art-library part) around the body,
    with the video's headline written in them (edit["bands"] = {"on": true, "headline": "…"}; on unless switched off).
    Long videos: the picture is fitted between the top and bottom bands (nothing hidden; the sides filled with a
    blurred copy). Shorts: the bands lie over the picture."""
    frames = ch["dir"] / "frames"
    png, spec_file = frames / f"band-{kind}.png", frames / "bands.json"
    if (bands or {}).get("on", True) is False or not png.exists() or not spec_file.exists():
        return body
    spec = json.loads(spec_file.read_text(encoding="utf-8")).get(kind) or {}
    w, h = final_size(kind, crisp)
    bw, bh = FULL_SIZES[kind]  # the bands are drawn at the full-size frame (1920x1080 or 1080x1920)
    if spec.get("over"):
        fc = f"[1:v]scale={w}:{h},format=rgba[f];[0:v][f]overlay=0:0"
    else:
        top = round(spec.get("top", 0) * h / bh / 2) * 2
        win = h - top - round(spec.get("bottom", 0) * h / bh / 2) * 2
        fc = (f"[0:v]split[a][b];[a]scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},gblur=sigma=30,"
              f"eq=brightness=-0.15[bg];[b]scale=-2:{win}:flags=lanczos[fg];[bg][fg]overlay=(W-w)/2:{top}[m];"
              f"[1:v]scale={w}:{h},format=rgba[f];[m][f]overlay=0:0")
    text = re.sub(r"\s+", " ", (bands or {}).get("headline") or "").replace("\\", "/").replace("{", "(").replace("}", ")").strip()
    hl = spec.get("headline")
    if text and hl:
        size, most, lines = hl.get("size", 52), hl.get("max", 40), hl.get("lines", 1)
        wrap = 2  # one line, never wrapped
        if len(text) > most:
            if lines >= 2 and len(text) <= most * 2:  # room for two lines (Shorts): wrap, hardly smaller
                size, wrap = round(size * 0.9), 0
            else:  # a long headline gets smaller, never below 60%
                size = max(round(size * 0.6), round(size * most * lines / len(text)))
                wrap = 0 if lines >= 2 else 2
        color = hl.get("color", "#FFFFFF").lstrip("#")
        bgr = color[4:6] + color[2:4] + color[0:2]
        an = 4 if hl.get("align") == "left" else 5
        ass = work / f"{kind}-{key}-headline.ass"
        ass.write_text(
            f"[Script Info]\nScriptType: v4.00+\nPlayResX: {bw}\nPlayResY: {bh}\nWrapStyle: {wrap}\n\n[V4+ Styles]\n"
            "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, "
            "Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, "
            "MarginR, MarginV, Encoding\n"
            # a thin outline in the text's own colour makes it read as bold, like a TV caption
            f"Style: Head,Baloo Thambi 2,{size},&H00{bgr},&H00{bgr},&H00{bgr},&H00000000,1,0,0,0,100,100,0,0,1,1.4,0,"
            f"{an},40,40,0,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
            f"Dialogue: 0,0:00:00.00,9:59:59.00,Head,,0,0,0,,{{\\an{an}\\pos({hl.get('x', 0)},{hl.get('y', 0)})}}{text}\n",
            encoding="utf-8")
        fc += "," + subtitle_filter(ass)
    out = work / f"{kind}-body-{key}-bands.mp4"
    ffmpeg("-i", rel(body), "-i", rel(png), "-filter_complex", fc + ",setsar=1,format=yuv420p[v]", "-map", "[v]",
           "-map", "0:a", *ENC_FINAL, "-c:a", "copy", rel(out))
    return out


def build_short(body: Path, ch: dict, out: Path, crisp: bool = True, work: Path | None = None,
                badge_on: bool = True, opening: bool = True, ending: bool = True, hook: Path | None = None) -> None:
    """The same order as a long video: [the best moment] + [the channel's opening] + body + [its ending, with its
    sound] + [its 1 s badge], each when it exists and is switched on, joined by copying."""
    anim = ch["dir"] / "animations"
    w, h = final_size("short", crisp)
    parts = ([hook] if hook else []) + ([cached(ch["dir"], "opening", w, h, fit=True)] if opening and (anim / "opening.mp4").exists() else []) + [body] + \
        ([cached(ch["dir"], "ending", w, h, True, fit=True)] if ending and (anim / "ending.mp4").exists() else []) + \
        ([cached(ch["dir"], "short-badge", w, h)] if badge_on and (anim / "short-badge.mp4").exists() else [])
    join(parts, out, work or out.parent)


THUMB_HTML = """<!doctype html><html><head><meta charset="utf-8"><style>
@font-face {{ font-family: Baloo; src: url("{font}"); }}
html, body {{ margin: 0; width: 1280px; height: 720px; overflow: hidden; font-family: Baloo, sans-serif; }}
.bg, .frame {{ position: absolute; inset: 0; width: 1280px; height: 720px; object-fit: cover; }}
.text {{ position: absolute; left: 44px; top: 28px; max-width: 880px; }}
.ta {{ display: inline; background: {title_bg}; color: #fff; font-size: 84px; font-weight: 800; line-height: 1.22;
      padding: 4px 22px 10px; border-radius: 12px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }}
.en {{ display: inline-block; margin-top: 14px; background: {en_bg}; color: {en_fg}; font-size: 40px; font-weight: 800;
      padding: 6px 18px; border-radius: 10px; }}
.day {{ position: absolute; right: 36px; top: 30px; background: #fff; color: {title_bg}; border: 6px solid {title_bg};
       border-radius: 22px; padding: 2px 18px 6px; font-size: 44px; font-weight: 800; line-height: 1.1; text-align: center; }}
.day small {{ display: block; font-size: 24px; color: {en_fg}; }}
.cut {{ position: absolute; right: 70px; bottom: 140px; height: {cut_h}px; max-width: 600px; object-fit: contain; z-index: 2;
       object-position: right bottom; filter: drop-shadow(6px 0 0 #fff) drop-shadow(-6px 0 0 #fff) drop-shadow(0 6px 0 #fff)
       drop-shadow(0 -6px 0 #fff) drop-shadow(0 14px 26px rgba(0,0,0,.55)); }}
</style></head><body>
<img class="bg" src="{bg}"><img class="frame" src="{frame}">{cut}
<div class="text" style="max-width: {text_w}px"><span class="ta">{ta}</span><br><span class="en">{en}</span></div>
{day}
</body></html>"""


def title_for(edit: dict, ch: str) -> dict:
    """The video's titles on one channel: its own (edit["channel"][ch]["title"]), else the shared ones."""
    own = ((edit.get("channel") or {}).get(ch) or {}).get("title") or {}
    shared = edit.get("title") or {}
    return {k: (own.get(k) or "").strip() or shared.get(k, "") for k in ("ta", "en")}


def bumper_on(edit: dict, which: str) -> bool:
    """The channel's opening, ending or Shorts badge in this video (edit["bumpers"]: opening, ending, short_opening,
    short_ending, badge): each on unless switched off."""
    return (edit.get("bumpers") or {}).get(which, True) is not False


def wants_hook(edit: dict, kind: str, pieces: int) -> bool:
    """The best moment before the opening (edit["hook"], on unless switched off): a long video with two or more
    pieces; a Short whenever its opening is on (one piece is enough: its middle is shown first)."""
    if edit.get("hook", True) is False:
        return False
    return pieces >= 2 if kind == "long" else (pieces >= 1 and bumper_on(edit, "short_opening"))


def thumb_moments(edit: dict) -> list[tuple[Path, float]]:
    """Three candidate frames for the thumbnail: the chosen moment first (if any), then the middles of the longest
    pieces of the long video (or three moments of a single piece)."""
    segs = (edit.get("long") or {}).get("segments", [])
    out = []
    th = edit.get("thumbnail", {})
    if "segment" in th and th["segment"] < len(segs):
        seg = segs[th["segment"]]
        out.append((source(seg["src"]), float(seg.get("in", 0)) + float(th.get("at", 0))))
    ranked = sorted(segs, key=lambda s: float(s.get("out", 0)) - float(s.get("in", 0)), reverse=True)
    for seg in ranked:
        a, b = float(seg.get("in", 0)), float(seg.get("out", 0))
        out.append((source(seg["src"]), (a + b) / 2))
    if len(out) < 3 and segs:
        seg = ranked[0]
        a, b = float(seg.get("in", 0)), float(seg.get("out", 0))
        out += [(source(seg["src"]), a + (b - a) * f) for f in (0.25, 0.75)]
    seen, unique = set(), []
    for src, at in out:
        key = (str(src), round(at))
        if key not in seen:
            seen.add(key)
            unique.append((src, at))
    return unique[:3]


SAM_PY = ROOT / "resources" / "rvc" / "Scripts" / "python.exe"
SAM_CKPT = ROOT / "resources" / "sam2" / "checkpoints" / "sam2.1_hiera_tiny.pt"


def cut_subject(src: Path, at: float, x: float, y: float, work: Path, n: int) -> tuple[Path, tuple[int, int]] | None:
    """The subject the person tapped (x, y: shares of the 1280x720 thumbnail picture) cut out of the full-size frame
    with SAM 2 (tools/sam_runner.py, Apache 2.0); None when SAM 2 is not set up or nothing sensible was found."""
    if not (SAM_PY.exists() and SAM_CKPT.exists()):
        print("  cut-out skipped: SAM 2 is not set up on this laptop")
        return None
    out = work / f"thumb-cut-{n}-{x:.3f}-{y:.3f}.png"
    full = work / f"thumb-full-{n}.png"
    ffmpeg("-ss", f"{at:.3f}", "-i", str(src), "-frames:v", "1", rel(full))
    w, h = video_size(full)
    scale = max(1280 / w, 720 / h)  # the thumbnail picture is the frame scaled to cover 1280x720, then centred
    fx = (x * 1280 + (w * scale - 1280) / 2) / (w * scale)
    fy = (y * 720 + (h * scale - 720) / 2) / (h * scale)
    job = work / f"thumb-cut-{n}.json"
    job.write_text(json.dumps({"items": [{"frame": str(full), "x": fx, "y": fy, "out": str(out), "crop": True}]}),
                   encoding="utf-8")
    try:
        r = subprocess.run([str(SAM_PY), str(ROOT / "tools" / "sam_runner.py"), "cut", str(job)], capture_output=True,
                           text=True, encoding="utf-8", errors="replace", timeout=600)
        for line in r.stdout.splitlines():
            if line.startswith("{"):
                d = json.loads(line)
                if d.get("done") and out.exists():
                    return out, tuple(d.get("size") or (0, 0))
                print("  cut-out skipped:", d.get("error", "nothing found"))
    except Exception as e:  # never stops a build: the usual thumbnail
        print("  cut-out skipped:", e)
    return None


def build_thumbnail(moment: tuple[Path, float], title: dict, ch_key: str, out_dir: Path, work: Path, n: int = 1,
                    day: int | None = None, cut: dict | None = None) -> Path:
    """One thumbnail choice: the frame at that moment (lifted a little), the channel frame, the titles, a day badge.
    cut {x, y}: the subject tapped there is lifted out (SAM 2), big with a white outline over the blurred picture."""
    src, at = moment
    bg = work / f"thumb-bg-{n}.png"
    first = ch_key == next(iter(CHANNELS))
    if first or not bg.exists():  # one frame grab serves both channels
        ffmpeg("-ss", f"{at:.3f}", "-i", str(src), "-frames:v", "1",
               "-vf", "scale=1280:720:force_original_aspect_ratio=increase:flags=lanczos,crop=1280:720,"
                      "eq=brightness=0.03:contrast=1.08:saturation=1.15,cas=0.4", rel(bg))
        ffmpeg("-i", rel(bg), "-q:v", "4", rel(out_dir / f"thumb-frame-{n}.jpg"))  # the plain picture, to tap in the app
    cut_html, cut_h, text_w = "", 560, 880
    if cut:
        made = work / f"thumb-cutmade-{n}.json"
        if not first and made.exists():  # cut once, for both channels
            d = json.loads(made.read_text(encoding="utf-8"))
            got = (Path(d["png"]), tuple(d["size"])) if d.get("png") else None
        else:
            got = cut_subject(src, at, float(cut.get("x", 0.5)), float(cut.get("y", 0.5)), work, n)
            made.write_text(json.dumps({"png": str(got[0]), "size": list(got[1])} if got else {}), encoding="utf-8")
        if got:
            png, (cw, chh) = got
            blur = work / f"thumb-blur-{n}.png"
            if first or not blur.exists():
                ffmpeg("-i", rel(bg), "-vf", "gblur=sigma=16,eq=brightness=-0.06:saturation=1.2", rel(blur))
            bg = blur
            cut_h = max(220, min(440, (chh or 440) * 4))  # big (above the channel badge), never over 4x its size: it would go soft
            cut_html = f'<img class="cut" src="{png.resolve().as_uri()}">'
            text_w = 620
    ch = CHANNELS[ch_key]
    badge = f'<div class="day">நாள் {day}<small>Day {day}</small></div>' if day else ""
    page = work / f"{ch_key}-thumbnail-{n}.html"
    page.write_text(THUMB_HTML.format(
        font=(FONTS / "BalooThambi2.ttf").as_uri(), bg=bg.resolve().as_uri(),
        frame=(ch["dir"] / "thumbnails" / "thumbnail-frame.png").resolve().as_uri()
              if (ch["dir"] / "thumbnails" / "thumbnail-frame.png").exists() else "data:,",
        ta=html.escape(title.get("ta", "")), en=html.escape(title.get("en", "")), day=badge, cut=cut_html, cut_h=cut_h,
        text_w=text_w,
        title_bg=ch["title_bg"], en_fg=ch["en_fg"], en_bg=ch["en_bg"]), encoding="utf-8")
    png = out_dir / f"{ch_key}-thumbnail-{n}.png"
    render(page, png, 1280, 720)
    return png


def chapters(edit: dict, starts: list[float], lead: float, body_len: float) -> list[dict]:
    """YouTube chapters for the long video: 0:00 for the start, then one per piece (pieces under 10 s join the
    next). YouTube shows them only with at least three chapters of 10 s or more, so otherwise none."""
    segs = edit["long"]["segments"]
    marks = [{"t": 0.0, "label": "தொடக்கம் · Intro"}]
    for i, (seg, t) in enumerate(zip(segs, starts)):
        at = lead + t
        line = (seg.get("label") or seg.get("line") or "").strip()
        label = " ".join(line.split()[:6]) or f"Part {i + 1}"
        if at - marks[-1]["t"] >= 10:
            marks.append({"t": round(at, 1), "label": label})
    end = lead + body_len
    marks = [m for k, m in enumerate(marks) if (marks[k + 1]["t"] if k + 1 < len(marks) else end) - m["t"] >= 10]
    return marks if len(marks) >= 3 and marks[0]["t"] == 0 else []


def preview(src: Path, out: Path) -> None:
    w, h = SIZES["long"] if "long" in src.name else SIZES["short"]
    scale = "scale=-2:720" if w > h else "scale=720:-2"
    ffmpeg("-i", rel(src), "-vf", scale, "-c:v", "libx264", "-preset", "veryfast", "-crf", "30", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", rel(out))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("edit", type=Path)
    ap.add_argument("--preview", action="store_true", help="also write small 720p copies for the app")
    ap.add_argument("--draft", action="store_true",
                    help="quick 720p versions only, written as <channel>-<kind>-preview.mp4 (for checking in the app)")
    ap.add_argument("--only", choices=["long", "short"], help="build just one kind")
    a = ap.parse_args()
    if a.draft:
        draft_mode()
    edit = json.loads(a.edit.read_text(encoding="utf-8"))
    global LANG
    LANG = "en" if edit.get("lang") == "en" else "ta"
    CHANNELS.update(load_channels(edit.get("channels")))
    MIX.update({k: max(0.0, min(2.0, float(v))) for k, v in (edit.get("mix") or {}).items() if k in MIX})
    if not CHANNELS:
        raise SystemExit("no channels to build for (channels.json, or the video's channels)")
    out_dir = a.edit.resolve().parent / "out"
    work = out_dir / "work"
    work.mkdir(parents=True, exist_ok=True)
    voice = edit.get("voice", {})
    written = []
    for kind in ("long", "short"):  # how many steps in all: each piece, the join, the hook, each channel, thumbnails
        if kind in edit and not (a.only and a.only != kind):
            n = len(edit[kind]["segments"])
            STEPS[1] += n + 1 + len(CHANNELS) + (1 if kind == "long" else 0) + (1 if wants_hook(edit, kind, n) else 0)
    for kind in ("long", "short"):
        if kind not in edit or (a.only and a.only != kind):
            continue
        crisp = edit.get("crisp", True)
        day = edit.get("day")
        strap = edit.get("strap") or " · ".join(x for x in ((f"Day {day}" if LANG == "en" else f"நாள் {day}") if day else "",
                                                             (edit.get("title") or {}).get("ta", "")) if x)
        music = edit.get("music") or {}
        music = music.get(kind, music) if isinstance(music.get(kind), dict) else music  # one track for both, or per kind
        body, cues, en_cues, starts = build_body(kind, edit[kind], voice, out_dir, work, edit.get("copyright", ""), crisp,
                                                 strap, music, edit.get("captions"))
        hook = None
        segs = edit[kind]["segments"]
        if wants_hook(edit, kind, len(segs)):
            # the best moment first: the middle of the longest piece, 2.5 s, with its own sound
            best = max(segs, key=lambda s: float(s.get("out", 0)) - float(s.get("in", 0)))
            mid = (float(best.get("in", 0)) + float(best.get("out", 0))) / 2
            hook_seg = {"src": best["src"], "in": max(0.0, mid - 1.25), "out": mid + 1.25, "line": "", "clip_volume": 1,
                        "fix": best.get("fix", {})}
            raw_hook, _, _ = build_segment(99, hook_seg, kind, voice, work, crisp)
            hook = finished(raw_hook, work / f"{kind}-hook.mp4", *final_size(kind, crisp))
            step(f"{KIND_NAME[kind]}: best moment made")
        if kind == "long":
            first_ch = next(iter(CHANNELS.values()))
            op = first_ch["dir"] / "animations" / "opening.mp4"
            lead = (duration(hook) if hook else 0) + (duration(op) if op.exists() and bumper_on(edit, "opening") else 0)
            marks = chapters(edit, starts, lead, duration(body))
            (out_dir / "chapters.json").write_text(json.dumps(marks, ensure_ascii=False, indent=1), encoding="utf-8")
            written.append(out_dir / "chapters.json")
        # the caption files for YouTube, timed to the whole video (the long one starts with the hook and opening)
        if kind == "short":  # the best moment and the Short's opening come before the body
            op = next(iter(CHANNELS.values()))["dir"] / "animations" / "opening.mp4"
            lead = (duration(hook) if hook else 0) + (duration(op) if op.exists() and bumper_on(edit, "short_opening") else 0.0)
        by = lead
        srt = out_dir / f"{kind}.srt"
        write_srt(shifted(cues, by), srt)
        written.append(srt)
        en_srt = out_dir / f"{kind}.en.srt"
        if en_cues:
            write_srt(shifted(en_cues, by), en_srt)
            written.append(en_srt)
        elif en_srt.exists():
            en_srt.unlink()
        for key, ch in CHANNELS.items():
            # a draft is only the small version for the app; the full-quality file keeps its own name
            out = out_dir / (f"{key}-{kind}-preview.mp4" if DRAFT else f"{key}-{kind}.mp4")
            mine = with_logo(body, ch, key, kind, crisp, work, edit.get("logo"))  # the channel's own logo, if chosen
            mine = with_bands(mine, ch, key, kind, crisp, work, edit.get("bands"))  # its frames and headline, if given
            if kind == "long":
                build_long(mine, ch, out, crisp, hook, work, bumper_on(edit, "opening"), bumper_on(edit, "ending"))
            else:
                build_short(mine, ch, out, crisp, work, bumper_on(edit, "badge"), bumper_on(edit, "short_opening"),
                            bumper_on(edit, "short_ending"), hook)
            written.append(out)
            step(f"{KIND_NAME[kind]} for {ch.get('name', key)} finished")
            if a.preview and not DRAFT:
                p = out_dir / f"{key}-{kind}-preview.mp4"
                preview(out, p)
                written.append(p)
        if kind == "long":
            shared_choice = int((edit.get("thumbnail") or {}).get("choice", 1))
            cut = (edit.get("thumbnail") or {}).get("cut") or {}
            for n, moment in enumerate(thumb_moments(edit), 1):
                for key in CHANNELS:
                    png = build_thumbnail(moment, title_for(edit, key), key, out_dir, work, n, day,
                                          cut if cut.get("choice") == n else None)
                    written.append(png)
                    choice = int(((edit.get("channel") or {}).get(key) or {}).get("thumbnail") or shared_choice)
                    if n == choice:  # the chosen one is also saved as <channel>-thumbnail.png for uploading
                        chosen = out_dir / f"{key}-thumbnail.png"
                        shutil.copyfile(png, chosen)
                        written.append(chosen)
            step("thumbnails made")
    for f in written:
        extra = f"  {duration(f):.1f} s" if f.suffix == ".mp4" else ""
        print("wrote", rel(f) + extra)


if __name__ == "__main__":
    main()
