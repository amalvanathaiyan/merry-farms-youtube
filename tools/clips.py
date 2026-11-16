"""Find Joy's clips and check each one (docs/app-plan.md, "Pick clips").

    resources/python/Scripts/python tools/clips.py            (prints every day's clips with their checks)

Clips are referred to as `drive:<day>/<file>` (e.g. `drive:20261116/feeder_set_up_20261116.mp4`), so an edit file
works on any laptop. `clips_dir()` finds where this laptop sees the Merry-Farms-Clips folder.
"""
import json
import os
import string
import subprocess
from pathlib import Path

from common import FFMPEG, FFPROBE

VIDEO = {".mp4", ".mov", ".m4v", ".3gp", ".mkv"}
FOLDER = "Merry-Farms-Clips"


def clips_dir() -> Path | None:
    """MF_CLIPS_DIR if set, else Google Drive for desktop's folder on any drive letter."""
    if os.environ.get("MF_CLIPS_DIR"):
        return Path(os.environ["MF_CLIPS_DIR"])
    for letter in string.ascii_uppercase:
        p = Path(f"{letter}:/My Drive/{FOLDER}")
        try:
            if p.is_dir():
                return p
        except OSError:
            continue
    return None


ARCHIVE = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "MerryFarmsWorker" / "archive"


def resolve(src: str) -> Path:
    """drive:<day>/<file> → the clip in Drive, or its copy in this laptop's archive once Drive's copy was cleared."""
    if src.startswith("drive:"):
        rel_path = src[len("drive:"):]
        base = clips_dir()
        if base is not None and (base / rel_path).exists():
            return base / rel_path
        for copy in ARCHIVE.glob(f"*/clips/{rel_path}"):
            return copy
        if base is None:
            raise FileNotFoundError(f"{FOLDER} folder not found on this laptop (set MF_CLIPS_DIR)")
        return base / rel_path
    return Path(src)


def probe(p: Path) -> dict:
    out = subprocess.run([FFPROBE, "-v", "error", "-show_entries",
                          "format=duration,bit_rate:format_tags=creation_time:stream=codec_type,width,height,"
                          "avg_frame_rate:stream_side_data=rotation", "-of", "json", str(p)],
                         capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def brightness(p: Path, seconds: float) -> float:
    """Average brightness 0–255 over a few frames."""
    step = max(1.0, seconds / 6)
    out = subprocess.run([FFMPEG, "-hide_banner", "-i", str(p), "-vf",
                          f"fps=1/{step:.2f},scale=160:-2,signalstats,metadata=print:key=lavfi.signalstats.YAVG",
                          "-an", "-f", "null", "-"], capture_output=True, text=True)
    vals = [float(l.rsplit("=", 1)[1]) for l in out.stderr.splitlines() if "YAVG=" in l]
    return sum(vals) / len(vals) if vals else -1


def check(p: Path) -> dict:
    """Facts about a clip and plain-language warnings for the PWA."""
    info = probe(p)
    fmt = info.get("format", {})
    v = next((s for s in info.get("streams", []) if s.get("codec_type") == "video"), {})
    w, h = v.get("width", 0), v.get("height", 0)
    rot = next((abs(int(d["rotation"])) for d in v.get("side_data_list", []) if "rotation" in d), 0)
    if rot in (90, 270):
        w, h = h, w
    secs = float(fmt.get("duration", 0))
    mbps = int(fmt.get("bit_rate", 0)) / 1e6
    rec = fmt.get("tags", {}).get("creation_time")
    light = brightness(p, secs)
    warn = []
    if min(w, h) < 1080:
        warn.append(f"low resolution ({w}×{h}): probably shared through another app; upload from the camera folder")
    elif mbps < 6:
        warn.append(f"compressed ({mbps:.1f} Mbps): probably shared through another app")
    if not rec:
        warn.append("no recording time in the file: not straight from the camera")
    if 0 <= light < 45:
        warn.append("very dark")
    return {"width": w, "height": h, "orientation": "portrait" if h > w else "landscape",
            "seconds": round(secs, 2), "mbps": round(mbps, 1), "recorded": rec,
            "brightness": round(light), "audio": any(s.get("codec_type") == "audio" for s in info.get("streams", [])),
            "warnings": warn}


def scan(cache: dict | None = None) -> dict:
    """{"days": {"20261116": [{"src": "drive:…", "name": …, "size": …, **check}]}}; unchanged files reuse `cache`."""
    base = clips_dir()
    if base is None:
        return {"error": f"{FOLDER} not found on this laptop", "days": {}}
    old = {c["src"]: c for d in (cache or {}).get("days", {}).values() for c in d}
    days = {}
    for day in sorted((d for d in base.iterdir() if d.is_dir()), reverse=True):
        items = []
        for f in sorted(day.iterdir()):
            if f.suffix.lower() not in VIDEO:
                continue
            src = f"drive:{day.name}/{f.name}"
            st = f.stat()
            prev = old.get(src)
            if prev and prev.get("size") == st.st_size and prev.get("mtime") == int(st.st_mtime):
                items.append(prev)
                continue
            try:
                items.append({"src": src, "name": f.name, "size": st.st_size, "mtime": int(st.st_mtime), **check(f)})
            except subprocess.CalledProcessError:
                items.append({"src": src, "name": f.name, "size": st.st_size, "mtime": int(st.st_mtime),
                              "warnings": ["could not be read (still uploading?)"]})
        items.sort(key=lambda c: c.get("recorded") or c["name"])
        days[day.name] = items
    return {"days": days}


if __name__ == "__main__":
    import sys
    sys.stdout.reconfigure(encoding="utf-8")
    print("clips folder:", clips_dir())
    for day, items in scan()["days"].items():
        print(day)
        for c in items:
            print(f"  {c['name']}  {c.get('width')}×{c.get('height')} {c.get('orientation')} {c.get('seconds')} s "
                  f"{c.get('mbps')} Mbps brightness {c.get('brightness')}")
            for w in c.get("warnings", []):
                print("    !", w)
