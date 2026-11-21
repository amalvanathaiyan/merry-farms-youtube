"""Captions on every video, on this laptop, without AI (faster-whisper, the free speech model in resources/models).

Before a build, each piece of a clip is listened to once: what people say in it is written down (Tamil) and, if wanted,
in English too (whisper's own translation). It is kept in the edit, on the piece, so the family can correct it in the
editor and it is not listened to again:

    seg["said"]       = [{"s": 12.4, "e": 15.1, "ta": "…", "en": "…"}, …]   times in the clip's own seconds
    seg["said_range"] = [in, out]   the part of the clip that was listened to (listened again only when it grows)
    seg["line_en"]    = English of the voice-over line, from the voice itself; "line_en_from" is the line it was
                        made from, so a changed line is translated again (and a hand-corrected English kept)

make_video.py turns them into the Tamil subtitles (long.srt / short.srt) and the English ones (long.en.srt …), which
are uploaded to YouTube as two caption tracks, and burned into the picture as settings.captions.burn says.

settings.json "captions": {"spoken": true, "english": true, "burn": "both" | "shorts" | "none"}

Speed: the medium model (the small one gets Tamil badly wrong) takes about 10 s per second of speech on an ordinary
laptop, silence almost nothing. So a draft does not wait: the worker listens right after it (a captions job) and the
next build has the words; the full-quality build always listens first.
"""
from __future__ import annotations

import re
from pathlib import Path

RATE = 16000
DEFAULTS = {"spoken": True, "english": True, "burn": "both"}
SIZE = "medium"
_MODELS: dict = {}
_AUDIO: dict = {}


def options(settings: dict | None) -> dict:
    got = (settings or {}).get("captions") or {}
    out = {**DEFAULTS, **{k: v for k, v in got.items() if k in DEFAULTS}}
    if out["burn"] not in ("both", "shorts", "none"):
        out["burn"] = "both"
    return out


def model(size: str = SIZE):
    from faster_whisper import WhisperModel
    from common import MODELS
    if size not in _MODELS:  # kept loaded while the worker runs
        _MODELS[size] = WhisperModel(size, device="cpu", compute_type="int8", download_root=str(MODELS))
    return _MODELS[size]


def audio(path: Path):
    from faster_whisper.audio import decode_audio
    key = str(path)
    if key not in _AUDIO:
        if len(_AUDIO) > 4:
            _AUDIO.clear()
        _AUDIO[key] = decode_audio(key, sampling_rate=RATE)
    return _AUDIO[key]


def _text(segments) -> str:
    return " ".join(s.text.strip() for s in segments).strip()


# How the speech model mishears the channels' names in English ("Mary Farnes", "Niva Joy Nitin"), put right
NAME_FIXES = [
    (re.compile(r"\b(?:m[ae]r+[iy]e?|meri|mary|marie|merri|merry)[\s-]*(?:f[ae]r+n?e?s|farms?|f[ae]rms?|pharm(?:e)?s|ferns?|fans)\b", re.I),
     "Merry Farms"),
    (re.compile(r"\bniva[\s-]*joy[\s-]*nit+h?in\b", re.I), "NivaJoyNithin"),
]


def fix_names(text: str) -> str:
    """The channels' names as they are written, in English the speech model wrote from listening."""
    for pattern, name in NAME_FIXES:
        text = pattern.sub(name, text)
    try:
        import channels
        for c in channels.load():  # any channel's exact name, in its own capitals
            n = (c.get("name") or "").strip()
            if n:
                text = re.sub(re.escape(n), n, text, flags=re.I)
    except Exception:
        pass
    return text


def believable(s) -> bool:
    """Whisper sometimes "hears" words in birdsong or wind ("Thank you for watching"); those come with a high
    no-speech chance together with a low confidence (whisper's own rule: a high no-speech chance alone is common when
    the sound starts in the middle of a sentence), or a very low confidence."""
    if not s.text.strip() or (s.end - s.start) < 0.3 or s.avg_logprob < -1.0:
        return False
    return not (s.no_speech_prob > 0.6 and s.avg_logprob < -0.5)


def listen(src: Path, a: float, b: float, size: str = SIZE, english: bool = True) -> list[dict]:
    """What is said in src between a and b seconds, as caption lines in the clip's own seconds."""
    sound = audio(src)
    piece = sound[int(a * RATE):int(b * RATE)]
    if len(piece) < RATE // 2:
        return []
    m = model(size)
    found, _ = m.transcribe(piece, language="ta", vad_filter=True, beam_size=5, condition_on_previous_text=False)
    out = [{"s": round(a + s.start, 2), "e": round(a + s.end, 2), "ta": s.text.strip()} for s in found if believable(s)]
    if english and out:
        # the whole piece translated in one go (a line cut out on its own often comes back empty), each English
        # sentence then given to the Tamil line it overlaps most
        en, _ = m.transcribe(piece, language="ta", task="translate", beam_size=5, vad_filter=True,
                             condition_on_previous_text=False)
        for item in out:
            item["en"] = ""
        for s in en:  # speech is already known to be there (the Tamil lines); translations score lower
            if not s.text.strip() or s.avg_logprob < -1.2:
                continue
            a2, b2 = a + s.start, a + s.end
            best = max(out, key=lambda x: min(b2, x["e"]) - max(a2, x["s"]))
            if min(b2, best["e"]) - max(a2, best["s"]) > 0:
                best["en"] = f"{best['en']} {s.text.strip()}".strip()
        for item in out:
            item["en"] = fix_names(item["en"])
    return out


def translate(path: Path, size: str = SIZE) -> str:
    """English of a voice (the app's voice of a line, or a recording), heard and translated by whisper."""
    found, _ = model(size).transcribe(str(path), language="ta", task="translate", beam_size=5, vad_filter=True,
                                      condition_on_previous_text=False)
    return fix_names(_text(found))


def covered(seg: dict) -> bool:
    r = seg.get("said_range")
    return bool(r) and r[0] <= float(seg.get("in", 0)) + 0.05 and r[1] >= float(seg.get("out", 0)) - 0.05


def pending(edit: dict, settings: dict | None) -> int:
    """How many pieces still need listening to (or their voice-over line translated)."""
    opt = options(settings)
    n = 0
    for kind in ("long", "short"):
        for seg in (edit.get(kind) or {}).get("segments", []):
            photo = Path(seg["src"]).suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
            line = (seg.get("line") or "").strip()
            if (opt["spoken"] and not photo and not covered(seg)) or                (opt["english"] and line and seg.get("line_en_from") != line and seg.get("voice_src") != "none"):
                n += 1
    return n


def fill(edit: dict, settings: dict | None, source, has_audio, voice_of, progress) -> int:
    """Listen to every piece that is not listened to yet. source(src) → the clip's file; has_audio(path) → bool;
    voice_of(seg) → the file of the piece's voice (app voice or recording) or None. Returns how many pieces changed."""
    opt = options(settings)
    if not (opt["spoken"] or opt["english"]):
        return 0
    todo = []
    for kind in ("long", "short"):
        for seg in (edit.get(kind) or {}).get("segments", []):
            todo.append(seg)
    changed = 0
    done_said: dict[tuple, tuple] = {}  # the same piece in the long video and the Short: listened to once
    for n, seg in enumerate(todo, 1):
        src = source(seg["src"])
        photo = src.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
        a, b = float(seg.get("in", 0)), float(seg.get("out", 0))
        if opt["spoken"] and not photo and not covered(seg) and b > a:
            key = (seg["src"], a, b)
            if key not in done_said:
                if not (src.exists() and has_audio(src)):
                    done_said[key] = ([], [a, b])
                else:
                    progress(f"writing down what is said ({n} of {len(todo)})")
                    # a little either side, so a word at the edge is not cut in half
                    pad_a, pad_b = max(0.0, a - 0.5), b + 0.5
                    said = [x for x in listen(src, pad_a, pad_b, SIZE, opt["english"])
                            if x["e"] > a + 0.2 and x["s"] < b - 0.2]
                    done_said[key] = (said, [a, b])
            seg["said"], seg["said_range"] = [dict(x) for x in done_said[key][0]], list(done_said[key][1])
            changed += 1
        line = (seg.get("line") or "").strip()
        if opt["english"] and line and seg.get("line_en_from") != line and seg.get("voice_src") != "none":
            path = voice_of(seg)
            if path:
                progress(f"English for the voice-over ({n} of {len(todo)})")
                try:
                    seg["line_en"] = translate(path)
                    seg["line_en_from"] = line
                    changed += 1
                except Exception as e:  # English is a nice extra: never stops the build
                    progress(f"no English for one line: {e}")
    return changed


CAPTION_KEYS = ("said", "said_range", "line_en", "line_en_from")


def merge_into(latest: dict, listened: dict) -> dict:
    """Put the caption fields of `listened` into `latest` (the edit as it is now in the link: someone may have saved
    while the laptop was listening), piece by piece where src, in and out still match."""
    for kind in ("long", "short"):
        mine = {(s["src"], s.get("in"), s.get("out")): s for s in (listened.get(kind) or {}).get("segments", [])}
        for seg in (latest.get(kind) or {}).get("segments", []):
            got = mine.get((seg["src"], seg.get("in"), seg.get("out")))
            if not got:
                continue
            if "said" in got and not covered(seg):  # a piece already listened to keeps the family's corrections
                seg["said"], seg["said_range"] = got["said"], got["said_range"]
            line = (seg.get("line") or "").strip()
            if got.get("line_en_from") and got["line_en_from"] == line and seg.get("line_en_from") != line:
                seg["line_en"], seg["line_en_from"] = got.get("line_en", ""), got["line_en_from"]
    return latest
