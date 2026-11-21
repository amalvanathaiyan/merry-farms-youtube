"""Exact word timing for the word-by-word captions: listen to the voice a line is actually spoken in (the app voice, a
trained voice, or a recording) with the laptop's speech model (faster-whisper "small", MIT, offline, no AI
subscription), take when each heard word starts and ends, and put the WRITTEN words on that time line by their
place in the text. The written line stays what is shown (the model may mishear a Tamil word); only the timing comes
from the sound, so pauses and slow or quick words follow the real speech. Heard times are kept per file content
(cache), so a rebuild does not listen again. Anything that fails returns [] and the caller shares the time out by
word length as before.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

from common import MODELS, ROOT

CACHE = ROOT / "resources" / "cache" / "wordtime"  # outside git
SIZE = "small"
_MODEL = []


def _model():
    if not _MODEL:
        from faster_whisper import WhisperModel
        _MODEL.append(WhisperModel(SIZE, device="cpu", compute_type="int8", download_root=str(MODELS)))
    return _MODEL[0]


def heard(path: Path, lang: str = "ta") -> list[tuple[float, float, str]]:
    """The words heard in a voice file, with their times in the file (seconds)."""
    try:
        key = hashlib.sha1(path.read_bytes()).hexdigest()[:16]
    except OSError:
        return []
    cached = CACHE / f"{key}-{lang}.json"
    if cached.exists():
        try:
            return [tuple(x) for x in json.loads(cached.read_text(encoding="utf-8"))]
        except ValueError:
            pass
    try:
        segments, _ = _model().transcribe(str(path), language=lang, word_timestamps=True, beam_size=5,
                                          vad_filter=False, condition_on_previous_text=False)
        words = [(round(w.start, 3), round(w.end, 3), w.word.strip()) for s in segments for w in (s.words or [])
                 if w.word.strip() and w.end > w.start]
    except Exception as e:  # never stops a build
        print("  word timing skipped:", e)
        return []
    CACHE.mkdir(parents=True, exist_ok=True)
    cached.write_text(json.dumps(words, ensure_ascii=False), encoding="utf-8")
    return words


def _interp(x: float, xs: list[float], ys: list[float]) -> float:
    if x <= xs[0]:
        return ys[0]
    for i in range(1, len(xs)):
        if x <= xs[i]:
            span = xs[i] - xs[i - 1]
            return ys[i] if span <= 0 else ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / span
    return ys[-1]


def align(text: str, words: list[tuple[float, float, str]], offset: float = 0.0) -> list[tuple[float, float, str]]:
    """Each written word of `text` with its start and end, from the heard words: a written word's place in the text
    (share of the letters before it) is matched to the same share of the heard letters, so the times follow the
    speech even when the heard words differ a little. A pause between heard words stays a pause."""
    written = text.split()
    if not written or not words:
        return []
    heard_len = [max(1, len(w)) for _, _, w in words]
    total_h = float(sum(heard_len))
    fs, ts, fe, te = [0.0], [words[0][0]], [0.0], [words[0][0]]
    acc = 0.0
    for (s, e, _), n in zip(words, heard_len):
        fs.append(acc / total_h); ts.append(s)
        acc += n
        fe.append(acc / total_h); te.append(e)
    wlen = [max(1, len(w)) for w in written]
    total_w = float(sum(wlen))
    out, acc = [], 0.0
    for w, n in zip(written, wlen):
        a = _interp(acc / total_w + 1e-9, fs, ts)  # a start lands on the next heard word's start, after a pause
        acc += n
        b = _interp(acc / total_w, fe, te)
        b = min(b, a + 0.1 * len(w) + 0.3)  # the speech model's word end often runs on into the silence after it
        out.append((round(float(offset + a), 3), round(float(offset + max(b, a + 0.08)), 3), w))
    for i in range(1, len(out)):  # never overlapping, never going back
        if out[i][0] < out[i - 1][1]:
            out[i - 1] = (out[i - 1][0], max(out[i - 1][0] + 0.05, out[i][0]), out[i - 1][2])
    return out
