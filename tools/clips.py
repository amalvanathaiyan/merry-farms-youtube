"""Find Joy's clips and check each one (docs/app-plan.md, "Pick clips").

    resources/python/Scripts/python tools/clips.py            (prints every day's clips with their checks)

Clips are referred to as `drive:<day>/<file>` (e.g. `drive:20261116/feeder_set_up_20261116.mp4`), so an edit file
works on any laptop. `clips_dir()` finds where this laptop sees the studio's clips folder: tenant #1's
Merry-Farms-Clips, or on a studio's own laptop the folder named in its Settings (settings.json → clips.folder,
default "Merry Frames Clips") under Google Drive for desktop's "My Drive", else Videos\<that name> on the laptop.
"""
import json
import os
import string
import subprocess
from pathlib import Path

from common import FFMPEG, FFPROBE

VIDEO = {".mp4", ".mov", ".m4v", ".3gp", ".mkv"}
PHOTO = {".jpg", ".jpeg", ".png", ".webp"}  # photos make pieces too (a slow zoom, 4 s by default)
PHOTO_SECONDS = 4.0


def is_photo(src: str) -> bool:
    return Path(src.split("?")[0]).suffix.lower() in PHOTO
FOLDER = "Merry-Farms-Clips"  # tenant #1's folder, and the portal laptops' shared library
OWN_DEFAULT = "Merry Frames Clips"  # a studio's own folder unless it names another (web/src/lib/clips-folder.ts)


def clean_folder(name: str) -> str:
    """The same cleaning as the app's cleanFolder: no characters Windows or Drive would not keep, at most 60."""
    import re
    return re.sub(r"\s+", " ", re.sub(r'[\\/:*?"<>|]+', " ", name or "")).strip()[:60]


def folder_name() -> str:
    """The clips folder's name for the studio being worked for (set by the worker, tools/worker.py enter_tenant)."""
    return os.environ.get("MF_CLIPS_NAME") or FOLDER


def in_drive(p: Path | None) -> bool:
    """Whether a library is inside Google Drive for desktop (so other laptops and the Drive app see it)."""
    return p is not None and "My Drive" in p.parts


LOCAL_LIBRARY = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "MerryFarmsWorker" / "clips"
INBOX = Path.home() / "Videos" / "Merry Frames Inbox"


def clips_dir() -> Path | None:
    """The clip library of the tenant being worked for (MF_TENANT; tools/tenants.py): tenant #1 uses the library
    itself, any other tenant its own folder _tenants/<id>/ inside it."""
    return clips_dir_for(os.environ.get("MF_TENANT", ""))


def clips_dir_for(tenant: str) -> Path | None:
    """The clip library of one tenant ("" or merryframes: the library itself)."""
    base = _library()
    if base is None or not tenant or tenant == "merryframes":
        return base
    own = base / "_tenants" / tenant
    own.mkdir(parents=True, exist_ok=True)
    return own


def _library() -> Path | None:
    """The clip library: MF_CLIPS_DIR if set (a folder chosen on this laptop), else the clips folder in Google Drive
    for desktop's My Drive (shared by every laptop and the Drive app), else this laptop's own library: on a studio's
    own laptop Videos\<folder name>, easy to find; on a portal laptop without Drive the hidden working library."""
    if os.environ.get("MF_CLIPS_DIR"):
        return Path(os.environ["MF_CLIPS_DIR"])
    name = folder_name()
    for letter in string.ascii_uppercase:
        p = Path(f"{letter}:/My Drive/{name}")
        try:
            if p.is_dir():
                return p
        except OSError:
            continue
    if os.environ.get("MF_OWN_LAPTOP"):
        own = Path.home() / "Videos" / name
        own.mkdir(parents=True, exist_ok=True)
        return own
    LOCAL_LIBRARY.mkdir(parents=True, exist_ok=True)
    return LOCAL_LIBRARY


def day_of(path: Path) -> str:
    """The day folder for a new clip: its recording date if the file has one, else its file date (YYYYMMDD)."""
    try:
        rec = probe(path).get("format", {}).get("tags", {}).get("creation_time")
        if rec:
            return rec[:10].replace("-", "")
    except Exception:
        pass
    import time
    return time.strftime("%Y%m%d", time.localtime(path.stat().st_mtime))


def file_into_library(src: Path, day: str | None = None, move: bool = True) -> Path:
    """Put a clip into the library under its day, never over another file of the same name."""
    import shutil
    base = clips_dir()
    day = day or day_of(src)
    target = base / day / src.name
    target.parent.mkdir(parents=True, exist_ok=True)
    n = 1
    while target.exists():
        target = target.with_name(f"{src.stem}-{n}{src.suffix}")
        n += 1
    (shutil.move if move else shutil.copy2)(str(src), str(target))
    return target


def sniff(f: Path) -> str:
    """The right extension for a video or photo whose name lost it (e.g. "20261119-Magogani", shared from a phone
    app), read from the file's first bytes; "" when it is not one."""
    try:
        with open(f, "rb") as fh:
            head = fh.read(16)
    except OSError:
        return ""
    if head[4:8] == b"ftyp":
        return ".mov" if head[8:12] == b"qt  " else ".mp4"
    if head[:4] == b"\x1aE\xdf\xa3":
        return ".mkv"
    if head[:3] == b"\xff\xd8\xff":
        return ".jpg"
    if head[:8] == b"\x89PNG\r\n\x1a\n":
        return ".png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return ".webp"
    return ""


def named_right(f: Path) -> Path:
    """A video or photo without its extension gets it added (so it is found and every tool reads it); else f."""
    if f.suffix.lower() in VIDEO | PHOTO or not f.is_file():
        return f
    ext = sniff(f)
    if not ext:
        return f
    target = f.with_name(f.name + ext)
    n = 1
    while target.exists():
        target = f.with_name(f"{f.name}-{n}{ext}")
        n += 1
    try:
        f.rename(target)
    except OSError:  # still being copied in: next time
        return f
    return target


def take_inbox() -> list[Path]:
    """Videos dropped in this laptop's Inbox folder (Videos\\Merry Frames Inbox) go into the library."""
    INBOX.mkdir(parents=True, exist_ok=True)
    moved = []
    for f in sorted(INBOX.iterdir()):
        f = named_right(f)
        if f.is_file() and f.suffix.lower() in VIDEO | PHOTO:
            try:
                with open(f, "rb"):
                    pass  # still being copied in? then it cannot be opened yet on Windows
                moved.append(file_into_library(f))
            except OSError:
                continue
    return moved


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


def check_photo(p: Path) -> dict:
    """Facts about a photo: its size, which way round it is, a warning if it is small."""
    v = next((s for s in probe(p).get("streams", []) if s.get("codec_type") == "video"), {})
    w, h = v.get("width", 0), v.get("height", 0)
    warn = [f"small picture ({w}×{h}): it will look soft in the video"] if min(w, h) < 720 else []
    return {"kind": "photo", "width": w, "height": h, "orientation": "portrait" if h > w else "landscape",
            "seconds": PHOTO_SECONDS, "audio": False, "warnings": warn}


def check(p: Path) -> dict:
    """Facts about a clip and plain-language warnings for the PWA."""
    if p.suffix.lower() in PHOTO:
        return check_photo(p)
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
    for day in sorted((d for d in base.iterdir() if d.is_dir() and d.name.isdigit() and len(d.name) == 8), reverse=True):
        items = []
        for f in sorted(named_right(f) for f in day.iterdir()):
            if f.suffix.lower() not in VIDEO | PHOTO:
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
