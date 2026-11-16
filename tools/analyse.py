"""Look at a clip without AI: scenes, movement, brightness, speech, and a small picture per scene.

    resources/python/Scripts/python tools/analyse.py drive:20261116/feeder_set_up_20261116.mp4 [out_folder]

One ffmpeg pass at 5 frames a second gives, per second, how much moves (mean frame difference) and how bright it
is, and where the scene changes; the speech detector built into faster-whisper (Silero VAD, on the laptop) finds
when someone speaks. Used by the worker's `analyse` job; the trims, the Short and the thumbnail are picked from it
(docs/app-plan.md, "Keeping AI use to a minimum"), and the pictures are what Claude sees when asked.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

from clips import probe, resolve
from common import FFMPEG, duration, ffmpeg

DARK = 45        # average brightness 0–255 below which a second counts as dark
BUSY = 14.0      # movement above which a second counts as shaky or very busy
MAX_PICTURES = 6


def frame_stats(p: Path) -> tuple[list[float], list[float], list[float]]:
    out = subprocess.run([FFMPEG, "-hide_banner", "-i", str(p), "-vf",
                          "fps=5,scale=320:-2,scdet=threshold=10,signalstats,metadata=print", "-an", "-f", "null", "-"],
                         capture_output=True, text=True, encoding="utf-8", errors="replace")
    t, move, light, cuts = None, {}, {}, []
    for line in out.stderr.splitlines():
        if m := re.search(r"pts_time:([\d.]+)", line):
            t = float(m.group(1))
        elif t is not None and (m := re.search(r"lavfi\.scd\.mafd=([\d.]+)", line)):
            move.setdefault(int(t), []).append(float(m.group(1)))
        elif t is not None and "lavfi.scd.time=" in line:
            cuts.append(round(t, 2))
        elif t is not None and (m := re.search(r"YAVG=([\d.]+)", line)):
            light.setdefault(int(t), []).append(float(m.group(1)))
    secs = max(list(move) + list(light) + [0]) + 1
    avg = lambda d, i: round(sum(d.get(i, [0])) / max(1, len(d.get(i, []))), 1)
    return [avg(move, i) for i in range(secs)], [avg(light, i) for i in range(secs)], cuts


def spans(flags: list[bool], min_len: int = 1) -> list[list[int]]:
    out, start = [], None
    for i, f in enumerate(flags + [False]):
        if f and start is None:
            start = i
        elif not f and start is not None:
            if i - start >= min_len:
                out.append([start, i])
            start = None
    return out


def speech(p: Path) -> list[list[float]]:
    try:
        from faster_whisper.audio import decode_audio
        from faster_whisper.vad import VadOptions, get_speech_timestamps
        audio = decode_audio(str(p), sampling_rate=16000)
    except Exception:
        return []  # no sound track
    ts = get_speech_timestamps(audio, VadOptions(min_speech_duration_ms=400))
    return [[round(s["start"] / 16000, 2), round(s["end"] / 16000, 2)] for s in ts]


def best_window(move: list[float], light: list[float], length: int) -> list[int]:
    """The stretch with the most going on that is not dark or shaky: a first pick for a Short or a trim."""
    if len(move) <= length:
        return [0, len(move)]
    score = [0 if l < DARK or m > BUSY else m for m, l in zip(move, light)]
    best = max(range(len(score) - length + 1), key=lambda i: sum(score[i:i + length]))
    return [best, best + length]


def analyse(src: str, pictures_dir: Path | None = None) -> dict:
    p = resolve(src)
    secs = duration(p)
    move, light, cuts = frame_stats(p)
    v = next(s for s in probe(p)["streams"] if s.get("codec_type") == "video")
    rot = next((abs(int(d["rotation"])) for d in v.get("side_data_list", []) if "rotation" in d), 0)
    w, h = (v["height"], v["width"]) if rot in (90, 270) else (v["width"], v["height"])
    bounds = [0.0] + [c for c in cuts if 0.5 < c < secs - 0.5] + [secs]
    scenes = [[round(a, 2), round(b, 2)] for a, b in zip(bounds, bounds[1:])]
    result = {
        "src": src, "seconds": round(secs, 2), "orientation": "portrait" if h > w else "landscape", "scenes": scenes,
        "movement": move, "brightness": light,
        "dark": spans([l < DARK for l in light]), "shaky": spans([m > BUSY for m in move], 2),
        "speech": speech(p), "best": best_window(move, light, min(8, int(secs))), "pictures": [],
    }
    if pictures_dir:
        pictures_dir.mkdir(parents=True, exist_ok=True)
        # one picture per scene, from its middle; long scenes get more, up to MAX_PICTURES in all
        times = []
        for a, b in scenes:
            n = max(1, min(3, int((b - a) // 6)))
            times += [a + (b - a) * (k + 0.5) / n for k in range(n)]
        if len(times) > MAX_PICTURES:
            times = [times[round(i * (len(times) - 1) / (MAX_PICTURES - 1))] for i in range(MAX_PICTURES)]
        stem = Path(src.split(":", 1)[-1]).stem
        for i, t in enumerate(times, 1):
            jpg = pictures_dir / f"{stem}-{i:02}.jpg"
            ffmpeg("-ss", f"{t:.2f}", "-i", str(p), "-frames:v", "1", "-vf", "scale=480:-2", "-q:v", "4", str(jpg))
            result["pictures"].append({"at": round(t, 2), "file": jpg.name})
    return result


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    r = analyse(sys.argv[1], Path(sys.argv[2]) if len(sys.argv) > 2 else None)
    print(json.dumps({k: v for k, v in r.items() if k not in ("movement", "brightness")}, ensure_ascii=False, indent=1))
