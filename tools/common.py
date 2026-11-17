"""Shared paths for the Merry Farms YouTube tools. Everything runs from the project folder, with the
portable programs in resources/ (not in git)."""
import os
import subprocess

import quiet  # noqa: F401  (no console windows for the programs the tools start)
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "resources"
FFMPEG = str(RES / "ffmpeg" / "ffmpeg.exe")
FFPROBE = str(RES / "ffmpeg" / "ffprobe.exe")
MODELS = RES / "models"
SHARED = ROOT / "shared"
FONTS = SHARED / "fonts"

import re
import sys

if sys.stdout:  # none when started without a window (pythonw)
    sys.stdout.reconfigure(encoding="utf-8")  # Tamil in the Windows console

# Subtitles burned onto the video: the app's font, white on a soft dark box, near the bottom. Sizes are pixels
# of a 1920×1080 (or 1080×1920) picture.
ASS_HEAD = """[Script Info]
ScriptType: v4.00+
PlayResX: {w}
PlayResY: {h}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Baloo Thambi 2,{size},&H00FFFFFF,&H00FFFFFF,&H60102A18,&H60102A18,1,0,0,0,100,100,0,0,3,14,0,2,{margin},{margin},{bottom},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""


def srt_to_ass(srt, out, w=1920, h=1080) -> Path:
    """Tamil needs libass's complex shaping, which only the `ass` filter offers; so subtitles go through ASS."""
    def t(s: str) -> str:
        hh, mm, rest = s.strip().split(":")
        ss, ms = rest.split(",")
        return f"{int(hh)}:{mm}:{ss}.{ms[:2]}"
    size, margin, bottom = (58, 160, 56) if w > h else (64, 70, 420)
    lines = [ASS_HEAD.format(w=w, h=h, size=size, margin=margin, bottom=bottom)]
    for block in re.split(r"\n\s*\n", Path(srt).read_text(encoding="utf-8").strip()):
        rows = block.strip().splitlines()
        if len(rows) < 3 or "-->" not in rows[1]:
            continue
        start, end = rows[1].split("-->")
        text = "\\N".join(r.strip() for r in rows[2:])
        lines.append(f"Dialogue: 0,{t(start)},{t(end)},Default,,0,0,0,,{text}\n")
    Path(out).write_text("".join(lines), encoding="utf-8")
    return Path(out)


def subtitle_filter(ass) -> str:
    return f"ass=filename='{rel(ass)}':fontsdir='{rel(FONTS)}':shaping=complex"


def rel(p) -> str:
    """A path relative to the project folder, with forward slashes (ffmpeg's filters choke on C:\\ paths)."""
    return Path(os.path.relpath(Path(p).resolve(), ROOT)).as_posix()


def ffmpeg(*args: str) -> None:
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", *args], cwd=ROOT, check=True)


def duration(p) -> float:
    out = subprocess.run([FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)],
                         capture_output=True, text=True, check=True)
    return float(out.stdout.strip())
