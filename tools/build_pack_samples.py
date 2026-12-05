"""Playable previews of a pack for the Art library (<pack>/previews/, small 720p copies with sound, put online by
tools/artlib.py publish under library/<pack>/preview/):

    opening.mp4, ending.mp4, short-badge.mp4   the animations with their sounds
    sample-long.mp4                           a real clip made the way make_video makes a video: opening + the clip
                                              (inside the pack's frames, with a sample headline) + ending
    sample-short.mp4                          the same clip upright: (frames over it) + the Shorts badge

    resources/python/Scripts/python tools/build_pack_samples.py SeithiSuvadu MerryFarms NivaJoyNithin [--clip <video>]
The clip: --clip, else the newest video in the clips library (tools/clips.py). The headline: pack.json
"sample_headline", else none.
"""
import argparse
import json
import subprocess
import tempfile
from pathlib import Path

import make_video as mv
from common import FFMPEG, ROOT


def small(src: Path, dst: Path, height: int) -> None:
    """A light copy for the app: about 720 lines, modest quality, sound kept."""
    subprocess.run([str(FFMPEG), "-hide_banner", "-loglevel", "error", "-y", "-i", str(src),
                    "-vf", f"scale=-2:{height}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", str(dst)], check=True)


def newest_clip() -> Path | None:
    import clips
    lib = clips._library()
    vids = [p for p in lib.rglob("*") if p.is_file() and p.stat().st_size > 2_000_000
            and p.suffix.lower() in (".mp4", ".mov", "")] if lib and lib.exists() else []
    return max(vids, key=lambda p: p.stat().st_mtime) if vids else None


def build(folder: str, clip: Path) -> list[Path]:
    d = ROOT / folder
    pack = json.loads((d / "pack.json").read_text(encoding="utf-8"))
    out = d / "previews"
    out.mkdir(exist_ok=True)
    ch = {"dir": d}
    made = []
    with tempfile.TemporaryDirectory() as tmp:
        t = Path(tmp)
        for name, kind in (("opening", "long"), ("ending", "long"), ("short-badge", "short")):
            if (d / "animations" / f"{name}.mp4").exists():
                w, h = mv.final_size(kind, False)
                small(mv.cached(d, name, w, h), out / f"{name}.mp4", 720 if kind == "long" else 1280)
                made.append(out / f"{name}.mp4")
        head = pack.get("sample_headline") or ""
        for kind in ("long", "short"):
            w, h = mv.final_size(kind, False)
            raw = t / f"{kind}-raw.mp4"
            subprocess.run([str(FFMPEG), "-hide_banner", "-loglevel", "error", "-y", "-ss", "2", "-t", "6", "-i", str(clip),
                            "-vf", f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}", "-c:v", "libx264",
                            "-c:a", "aac", str(raw)], check=True)
            body = mv.finished(raw, t / f"{kind}-body.mp4", w, h)
            body = mv.with_bands(body, ch, folder.lower(), kind, False, t, {"headline": head})
            full = t / f"sample-{kind}.mp4"
            if kind == "long":
                mv.build_long(body, ch, full, False, None, t)
            else:
                mv.build_short(body, ch, full, False, t, True, False, False, None)
            small(full, out / f"sample-{kind}.mp4", 720 if kind == "long" else 1280)
            made.append(out / f"sample-{kind}.mp4")
    return made


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("packs", nargs="+")
    ap.add_argument("--clip", type=Path)
    a = ap.parse_args()
    clip = a.clip or newest_clip()
    if not clip:
        raise SystemExit("no clip to make the samples with: pass --clip <video>")
    print("clip:", clip.name)
    for f in a.packs:
        for p in build(f, clip):
            print("wrote", p.relative_to(ROOT), f"{p.stat().st_size // 1000} KB")
