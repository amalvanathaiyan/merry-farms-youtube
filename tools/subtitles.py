"""Subtitles from speech, on this laptop (nothing is uploaded).

    resources/python/Scripts/python tools/subtitles.py episodes/<name>/raw/clip.mp4 --lang ta
writes clip.ta.srt next to the clip. Read it through and fix the Tamil words it got wrong.

--model: small (fast, rougher Tamil), medium (default), large-v3 (best Tamil, slowest). Downloaded once into
resources/models.
"""
import argparse
from pathlib import Path

from faster_whisper import WhisperModel

from common import MODELS


def stamp(t: float) -> str:
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("media", type=Path)
    ap.add_argument("--lang", default="ta")
    ap.add_argument("--model", default="medium")
    a = ap.parse_args()
    model = WhisperModel(a.model, device="cpu", compute_type="int8", download_root=str(MODELS))
    segments, _ = model.transcribe(str(a.media), language=a.lang, vad_filter=True, word_timestamps=True)
    out = a.media.with_suffix(f".{a.lang}.srt")
    # Short subtitles: a new one after a comma or full stop, or once a line reaches about 40 letters
    cues, words = [], []
    for seg in segments:
        for w in seg.words:
            words.append(w)
            text = "".join(x.word for x in words).strip()
            if len(text) >= 40 or w.word.rstrip()[-1:] in ",.?!" or w is seg.words[-1]:
                cues.append((words[0].start, w.end, text))
                words = []
    lines = []
    for i, (start, end, text) in enumerate(cues, 1):
        lines += [str(i), f"{stamp(start)} --> {stamp(end)}", text, ""]
        print(f"{stamp(start)}  {text}")
    out.write_text("\n".join(lines), encoding="utf-8")
    print("wrote", out)


if __name__ == "__main__":
    main()
