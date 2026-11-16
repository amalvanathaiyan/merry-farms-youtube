"""Make a short sample of every free Tamil voice (the same sentence) and put it in the link as voices/<id>.mp3, so
the app can play them before you choose.

    resources/python/Scripts/python tools/voice_samples.py
"""
import sys
from pathlib import Path

import edge_tts

sys.path.insert(0, str(Path(__file__).parent))
import worker  # noqa: E402  (this laptop's link)
from link import open_link  # noqa: E402
from make_video import VOICES  # noqa: E402

LINE = "வணக்கம்! இது எங்கள் பண்ணை. இன்று குஞ்சுகளுக்குத் தீவனமும் தண்ணீரும் வைக்கிறோம்."

link = open_link(worker.load_config())
out = worker.HOME / "voices"
out.mkdir(parents=True, exist_ok=True)
for vid, name in VOICES.items():
    mp3 = out / f"{vid}.mp3"
    edge_tts.Communicate(LINE, name).save_sync(str(mp3))
    link.put_file(mp3, f"voices/{vid}.mp3")
    print("sample", vid)
