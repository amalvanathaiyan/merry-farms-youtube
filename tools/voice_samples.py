"""Make a short sample of every free voice (the same sentence: Tamil, or English for the English voices) and put it in
the link as voices/<id>.mp3, so the app can play them before you choose. Samples already made are kept (--all: all
again).

    resources/python/Scripts/python tools/voice_samples.py [--all]
"""
import sys
from pathlib import Path

import edge_tts

sys.path.insert(0, str(Path(__file__).parent))
import worker  # noqa: E402  (this laptop's link)
from link import open_link  # noqa: E402
from make_video import VOICES  # noqa: E402

LINE = "வணக்கம்! இது எங்கள் பண்ணை. இன்று குஞ்சுகளுக்குத் தீவனமும் தண்ணீரும் வைக்கிறோம்."
LINE_EN = "Hello! This is our farm. Today we are giving the chicks their feed and fresh water."

link = open_link(worker.load_config())
out = worker.HOME / "voices"
out.mkdir(parents=True, exist_ok=True)
have = set(link.list("voices/"))
for vid, name in VOICES.items():
    if f"voices/{vid}.mp3" in have and "--all" not in sys.argv:
        continue
    mp3 = out / f"{vid}.mp3"
    edge_tts.Communicate(LINE_EN if name.startswith("en-") else LINE, name).save_sync(str(mp3))
    link.put_file(mp3, f"voices/{vid}.mp3")
    print("sample", vid)
