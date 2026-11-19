"""Auto-framing for Shorts: when a sideways clip is cut to an upright Short, follow what moves instead of cropping the
middle. Free and local: a small grey copy of the piece (4 pictures a second) is compared picture by picture; where
things change most is where the action is (a child, a hen, hands at the feeder — no face needed). That path is
smoothed (no jitter, a calm glide) and turned into a moving crop for ffmpeg.

    track(src, t_in, span) -> [(seconds into the piece, left edge 0…1 of the upright window)]  (or [] = the middle)
    crop_x(keys, speed)    -> the ffmpeg expression for crop's x (in pixels of the scaled picture)
"""
from __future__ import annotations

import json
import subprocess
from hashlib import sha1
from pathlib import Path

import numpy as np

from common import FFMPEG, ROOT

FPS = 4          # pictures a second looked at
SMALL_W = 160    # width of the small copy
NOISE = 14       # grey-level change below which a pixel counts as still (sensor noise, compression)
DEADZONE = 0.22  # of the window's width: action this close to the middle does not move the window
MAX_SPEED = 0.22  # of the picture's width per second: the fastest the window glides


def _frames(src: Path, t_in: float, span: float, sw: int, sh: int) -> np.ndarray:
    h = max(2, round(SMALL_W * sh / sw / 2) * 2)
    out = subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-ss", f"{t_in:.3f}", "-t", f"{span:.3f}",
                          "-i", str(src), "-vf", f"fps={FPS},scale={SMALL_W}:{h},format=gray", "-f", "rawvideo", "-"],
                         cwd=ROOT, capture_output=True, check=True).stdout
    n = len(out) // (SMALL_W * h)
    return np.frombuffer(out[: n * SMALL_W * h], dtype=np.uint8).reshape(n, h, SMALL_W).astype(np.int16)


def track(src: Path, t_in: float, span: float, sw: int, sh: int, cache: Path | None = None) -> list[tuple[float, float]]:
    """Where the upright window should be over the piece: [(t, left)], left = the window's left edge as a share of
    the picture's width. Empty when the clip is not sideways or nothing clearly moves (then the middle is used)."""
    if sw <= sh:
        return []
    win = (sh * 9 / 16) / sw  # the upright window's width as a share of the sideways picture
    key = sha1(f"{src}|{t_in:.2f}|{span:.2f}|{Path(src).stat().st_mtime if Path(src).exists() else 0}".encode()).hexdigest()[:16]
    if cache:
        hit = cache / f"follow-{key}.json"
        if hit.exists():
            return [tuple(k) for k in json.loads(hit.read_text())]
    frames = _frames(src, t_in, span, sw, sh)
    if len(frames) < 3:
        return []
    centres, weights = [], []
    cols = np.arange(frames.shape[2]) + 0.5
    for a, b in zip(frames[:-1], frames[1:]):
        moved = np.abs(b - a)
        moved[moved < NOISE] = 0
        energy = moved.sum(axis=0).astype(float)
        total = energy.sum()
        if total <= 0:
            centres.append(None)
            weights.append(0.0)
            continue
        spread = (energy > energy.max() * 0.3).mean()  # the whole picture changing = the camera moved, not the action
        centres.append(float((cols * energy).sum() / total / frames.shape[2]))
        weights.append(float(total) * (1.0 - spread))
    if not any(w > 0 for w in weights) or max(weights) < frames.shape[1] * 40:
        return []  # nothing clearly moves: keep the middle
    # fill the still moments with the nearest known place, then a running median against flicker
    known = [c for c in centres if c is not None]
    last = known[0]
    filled = []
    for c in centres:
        last = c if c is not None else last
        filled.append(last)
    med = [float(np.median(filled[max(0, i - 2): i + 3])) for i in range(len(filled))]
    # the window: stays put while the action is near its middle, glides (limited speed) when it is not
    lo, hi = 0.0, 1.0 - win
    left = min(hi, max(lo, med[0] - win / 2))
    keys = [(0.0, round(left, 4))]
    step = MAX_SPEED / FPS
    for i, c in enumerate(med[1:], 1):
        want = min(hi, max(lo, c - win / 2))
        if abs((left + win / 2) - c) > win * DEADZONE:
            left += max(-step, min(step, want - left))
        keys.append((round(i / FPS, 3), round(left, 4)))
    # keep only the turning points (a short expression for ffmpeg)
    slim = [keys[0]]
    for i in range(1, len(keys) - 1):
        if abs((keys[i][1] - slim[-1][1]) - (keys[i + 1][1] - keys[i][1]) * (keys[i][0] - slim[-1][0]) / max(1e-6, keys[i + 1][0] - keys[i][0])) > 0.004:
            slim.append(keys[i])
    slim.append(keys[-1])
    if cache:
        cache.mkdir(parents=True, exist_ok=True)
        (cache / f"follow-{key}.json").write_text(json.dumps(slim))
    return slim


def crop_x(keys: list[tuple[float, float]], speed: float = 1.0) -> str:
    """crop's x for ffmpeg: straight lines between the key points (t on screen = t in the clip / speed), in pixels of
    the scaled picture; clamped so the window never leaves it."""
    pts = [(t / speed, x) for t, x in keys]
    expr = f"{pts[-1][1]:.4f}"
    for (t0, x0), (t1, x1) in reversed(list(zip(pts[:-1], pts[1:]))):
        d = max(1e-3, t1 - t0)
        expr = f"if(lt(t\\,{t1:.3f})\\,{x0:.4f}+({x1 - x0:.4f})*(t-{t0:.3f})/{d:.3f}\\,{expr})"
    return f"max(0\\,min(iw-ow\\,iw*({expr})))"
