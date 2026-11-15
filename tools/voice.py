"""AI voice-over from a script, with matching subtitles.

    resources/python/Scripts/python tools/voice.py episodes/<name>/script.ta.txt --voice pallavi
writes voice-<voice>.mp3 and voice-<voice>.srt next to the script.

Voices: pallavi (Tamil, female), valluvar (Tamil, male), or any full edge-tts name (en-IN-NeerjaNeural …).
--rate slows or speeds the voice, e.g. --rate=-10% for a calmer read.
Note: edge-tts uses Microsoft Edge's read-aloud voices; fine for trying out, check the terms before relying on it.
"""
import argparse
from pathlib import Path

import edge_tts

VOICES = {"pallavi": "ta-IN-PallaviNeural", "valluvar": "ta-IN-ValluvarNeural",
          "neerja": "en-IN-NeerjaNeural", "prabhat": "en-IN-PrabhatNeural"}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("script", type=Path)
    ap.add_argument("--voice", default="pallavi")
    ap.add_argument("--rate", default="+0%")
    a = ap.parse_args()
    voice = VOICES.get(a.voice, a.voice)
    text = " ".join(l.strip() for l in a.script.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#"))
    stem = a.script.parent / f"voice-{a.voice}"
    tts = edge_tts.Communicate(text, voice, rate=a.rate)
    subs = edge_tts.SubMaker()
    with open(stem.with_suffix(".mp3"), "wb") as f:
        for chunk in tts.stream_sync():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] in ("WordBoundary", "SentenceBoundary"):
                subs.feed(chunk)
    stem.with_suffix(".srt").write_text(subs.get_srt(), encoding="utf-8")
    print("wrote", stem.with_suffix(".mp3"), "and", stem.with_suffix(".srt"))


if __name__ == "__main__":
    main()
