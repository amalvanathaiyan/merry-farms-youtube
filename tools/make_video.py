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
- `fix` (per segment): {"stabilize": true, "brighten": true}; set by the worker from the clip's analysis.
- `crisp` (default true): the clean-up above, light sharpening, background-noise removal and ducking; final videos at
  high quality (CRF 18); long videos exported at 1440p so YouTube shows them sharper.
- `thumbnail.at` is seconds into that segment of the long video (default: its middle).
- `copyright`: a small mark on the whole video (top right on long videos, top left on Shorts); the worker fills it
  from the app's settings (default "© <year> Merry Frames").

Writes into episodes/<id>/out/: `<channel>-long.mp4`, `<channel>-short.mp4`, `long.srt`, `short.srt`
(for uploading as YouTube captions), `<channel>-thumbnail.png`; with --preview also small 720p copies for the app.
Voice-over lines are cached in out/work/, so changing one line only re-voices that line.
"""
import argparse
import hashlib
import html
import json
import re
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
          "venba": "ta-SG-VenbaNeural", "anbu": "ta-SG-AnbuNeural"}
CHANNELS = {
    "merryfarms": {"dir": ROOT / "MerryFarms", "title_bg": "#A8262B", "en_fg": "#1F6B3A", "en_bg": "#FFF6D6"},
    "nivajoynithin": {"dir": ROOT / "NivaJoyNithin", "title_bg": "#8A4A22", "en_fg": "#3D7A33", "en_bg": "#FFF9E8"},
}
SIZES = {"long": (1920, 1080), "short": (1080, 1920)}
VOICE_DELAY = 0.25  # seconds of clip before the voice starts
VOICE_TAIL = 0.4    # seconds of clip after the voice ends
ENDING_FADE = 0.3
ENC_V = ["-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30"]
# Finished videos: higher quality, since YouTube compresses again
ENC_FINAL = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", "30"]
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


def fit_filter(src_wh: tuple[int, int], w: int, h: int, pre: str = "") -> str:
    """Fill the frame; a clip filmed the other way round sits on a blurred, enlarged copy of itself. `pre` is a chain
    of clean-up filters (stabilise, brighten …) applied to the clip first. Lanczos keeps upscaled clips sharper."""
    same_way = (src_wh[0] >= src_wh[1]) == (w >= h)
    cover = f"scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos,crop={w}:{h}"
    head = f"[0:v]{pre}," if pre else "[0:v]"
    if same_way:
        return f"{head}{cover},setsar=1[v0]"
    return (f"{head}split[a][b];[a]{cover},boxblur=40:2,eq=brightness=-0.08[bg];"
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
    line = (seg.get("line") or "").strip()
    fix = seg.get("fix", {}) if crisp else {}
    vlen = None
    length = shown
    inputs = ["-ss", f"{t_in:.3f}", "-t", f"{span:.3f}", "-i", str(src)]
    if line:
        mp3, vlen = voice_line(line, voice, work)
        length = max(shown, VOICE_DELAY + vlen + VOICE_TAIL)
        inputs += ["-i", str(mp3)]
    hold = max(0.0, length - shown)

    pre = []
    if fix.get("stabilize"):
        pre.append(stabilise(src, t_in, span, work, i, kind))
    if fix.get("brighten"):
        pre += ["hqdn3d=2:2:6:6", "eq=brightness=0.06:contrast=1.08:saturation=1.12:gamma=1.12"]
    if speed != 1:
        pre.append(f"setpts=PTS/{speed:.4f}")
    post = ",cas=0.35" if crisp else ""
    fc = (fit_filter(video_size(src), w, h, ",".join(pre)) +
          f";[v0]fps=30{post},tpad=stop_mode=clone:stop_duration={hold:.3f}[v]")

    vol = float(seg.get("clip_volume", (0.5 if crisp else 0.25) if line else 1.0))
    if has_audio(src):
        clean = ",afftdn=nf=-25" if crisp else ""
        tempo = f",{atempo(speed)}" if speed != 1 else ""
        fc += f";[0:a]aresample=48000,aformat=channel_layouts=stereo{clean}{tempo},volume={vol},apad[ca]"
    else:
        fc += ";anullsrc=r=48000:cl=stereo[ca]"
    if line:
        ms = int(VOICE_DELAY * 1000)
        fc += f";[1:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms},apad[va]"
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


def build_body(kind: str, part: dict, voice: dict, out_dir: Path, work: Path, mark: str = "",
               crisp: bool = True) -> tuple[Path, Path]:
    """All segments of one kind, joined, with subtitles burned in and the loudness levelled."""
    w, h = SIZES[kind]
    limit = 42 if kind == "long" else 26
    files, cues, t = [], [], 0.0
    for i, seg in enumerate(part["segments"]):
        f, length, vlen = build_segment(i, seg, kind, voice, work, crisp)
        files.append(f)
        if vlen:
            pieces = chunks(seg["line"], limit)
            total = sum(len(p) for p in pieces)
            start = t + VOICE_DELAY
            for p in pieces:
                end = start + vlen * len(p) / total
                cues.append((start, end, p))
                start = end
        t += length
    lst = work / f"{kind}-list.txt"
    lst.write_text("".join(f"file '{f.name}'\n" for f in files), encoding="utf-8")
    joined = work / f"{kind}-joined.mp4"
    ffmpeg("-f", "concat", "-safe", "0", "-i", rel(lst), "-c", "copy", rel(joined))
    srt = out_dir / f"{kind}.srt"
    write_srt(cues, srt)
    body = work / f"{kind}-body.mp4"
    vf = "null"
    if cues or mark:
        ass = srt_to_ass(srt, work / f"{kind}.ass", w, h)
        if mark:
            add_mark(ass, mark, kind, duration(joined), w, h)
        vf = subtitle_filter(ass)
    ffmpeg("-i", rel(joined), "-vf", vf, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000",
           *ENC_V, *ENC_A, rel(body))
    return body, srt


NORM_V = "fps=30,scale={w}:{h},setsar=1,format=yuv420p,settb=AVTB"
NORM_A = "aresample=48000,aformat=channel_layouts=stereo"


def build_long(body: Path, ch: dict, out: Path, crisp: bool = True) -> None:
    """Opening (cut) + body + ending (short fade in). Crisp: exported at 1440p, so YouTube serves it with its better
    codec (VP9) and it looks sharper even on 1080p screens."""
    opening, ending = ch["dir"] / "animations" / "opening.mp4", ch["dir"] / "animations" / "ending.mp4"
    nv = NORM_V.format(w=1920, h=1080)
    first = duration(opening) + duration(body)
    fc = (f"[0:v]{nv}[ov];[1:v]{nv}[bv];[2:v]{nv}[ev];[0:a]{NORM_A}[oa];[1:a]{NORM_A}[ba];[2:a]{NORM_A}[ea];"
          f"[ov][oa][bv][ba]concat=n=2:v=1:a=1[mv][ma];"
          f"[mv][ev]xfade=transition=fade:duration={ENDING_FADE}:offset={first - ENDING_FADE:.3f}"
          f"{',scale=2560:1440:flags=lanczos' if crisp else ''}[v];"
          f"[ma][ea]acrossfade=d={ENDING_FADE}[a]")
    ffmpeg("-i", rel(opening), "-i", rel(body), "-i", rel(ending), "-filter_complex", fc,
           "-map", "[v]", "-map", "[a]", *ENC_FINAL, *ENC_A, "-movflags", "+faststart", rel(out))


def build_short(body: Path, ch: dict, out: Path, crisp: bool = True) -> None:
    """Body + the channel's 1 s badge (cut), when the badge exists."""
    badge = ch["dir"] / "animations" / "short-badge.mp4"
    if not badge.exists():
        ffmpeg("-i", rel(body), "-c", "copy", "-movflags", "+faststart", rel(out))
        return
    nv = NORM_V.format(w=1080, h=1920)
    fc = f"[0:v]{nv}[bv];[1:v]{nv}[gv];[0:a]{NORM_A}[ba];[1:a]{NORM_A}[ga];[bv][ba][gv][ga]concat=n=2:v=1:a=1[v][a]"
    ffmpeg("-i", rel(body), "-i", rel(badge), "-filter_complex", fc, "-map", "[v]", "-map", "[a]",
           *ENC_FINAL, *ENC_A, "-movflags", "+faststart", rel(out))


THUMB_HTML = """<!doctype html><html><head><meta charset="utf-8"><style>
@font-face {{ font-family: Baloo; src: url("{font}"); }}
html, body {{ margin: 0; width: 1280px; height: 720px; overflow: hidden; font-family: Baloo, sans-serif; }}
.bg, .frame {{ position: absolute; inset: 0; width: 1280px; height: 720px; object-fit: cover; }}
.text {{ position: absolute; left: 44px; top: 28px; max-width: 880px; }}
.ta {{ display: inline; background: {title_bg}; color: #fff; font-size: 84px; font-weight: 800; line-height: 1.22;
      padding: 4px 22px 10px; border-radius: 12px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }}
.en {{ display: inline-block; margin-top: 14px; background: {en_bg}; color: {en_fg}; font-size: 40px; font-weight: 800;
      padding: 6px 18px; border-radius: 10px; }}
</style></head><body>
<img class="bg" src="{bg}"><img class="frame" src="{frame}">
<div class="text"><span class="ta">{ta}</span><br><span class="en">{en}</span></div>
</body></html>"""


def build_thumbnail(long_body_src: tuple[Path, float], title: dict, ch_key: str, out_dir: Path, work: Path) -> Path:
    src, at = long_body_src
    bg = work / "thumb-bg.png"
    if ch_key == next(iter(CHANNELS)):  # one frame grab serves both channels
        ffmpeg("-ss", f"{at:.3f}", "-i", str(src), "-frames:v", "1",
               "-vf", "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720", rel(bg))
    ch = CHANNELS[ch_key]
    page = work / f"{ch_key}-thumbnail.html"
    page.write_text(THUMB_HTML.format(
        font=(FONTS / "BalooThambi2.ttf").as_uri(), bg=bg.resolve().as_uri(),
        frame=(ch["dir"] / "thumbnails" / "thumbnail-frame.png").resolve().as_uri(),
        ta=html.escape(title.get("ta", "")), en=html.escape(title.get("en", "")),
        title_bg=ch["title_bg"], en_fg=ch["en_fg"], en_bg=ch["en_bg"]), encoding="utf-8")
    png = out_dir / f"{ch_key}-thumbnail.png"
    render(page, png, 1280, 720)
    return png


def preview(src: Path, out: Path) -> None:
    w, h = SIZES["long"] if "long" in src.name else SIZES["short"]
    scale = "scale=-2:720" if w > h else "scale=720:-2"
    ffmpeg("-i", rel(src), "-vf", scale, "-c:v", "libx264", "-preset", "veryfast", "-crf", "30", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", rel(out))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("edit", type=Path)
    ap.add_argument("--preview", action="store_true", help="also write small 720p copies for the app")
    ap.add_argument("--only", choices=["long", "short"], help="build just one kind")
    a = ap.parse_args()
    edit = json.loads(a.edit.read_text(encoding="utf-8"))
    out_dir = a.edit.resolve().parent / "out"
    work = out_dir / "work"
    work.mkdir(parents=True, exist_ok=True)
    voice = edit.get("voice", {})
    written = []
    for kind in ("long", "short"):
        if kind not in edit or (a.only and a.only != kind):
            continue
        body, srt = build_body(kind, edit[kind], voice, out_dir, work, edit.get("copyright", ""), edit.get("crisp", True))
        written.append(srt)
        for key, ch in CHANNELS.items():
            out = out_dir / f"{key}-{kind}.mp4"
            (build_long if kind == "long" else build_short)(body, ch, out, edit.get("crisp", True))
            written.append(out)
            if a.preview:
                p = out_dir / f"{key}-{kind}-preview.mp4"
                preview(out, p)
                written.append(p)
        if kind == "long":
            th = edit.get("thumbnail", {})
            seg = edit["long"]["segments"][th.get("segment", 0)]
            src = source(seg["src"])
            t_in, t_out = float(seg.get("in", 0)), float(seg.get("out", duration(src)))
            at = t_in + float(th.get("at", (t_out - t_in) / 2))
            for key in CHANNELS:
                written.append(build_thumbnail((src, at), edit.get("title", {}), key, out_dir, work))
    for f in written:
        extra = f"  {duration(f):.1f} s" if f.suffix == ".mp4" else ""
        print("wrote", rel(f) + extra)


if __name__ == "__main__":
    main()
