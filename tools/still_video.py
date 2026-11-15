"""A video from one picture and a voice, with the subtitles burned in (for announcements, tests, audio-only clips).

    resources/python/Scripts/python tools/still_video.py MerryFarms/brand/banner-2560x1440.png voice.mp3 voice.srt MerryFarms/videos/out.mp4
"""
import argparse
from pathlib import Path

from common import ffmpeg, rel, srt_to_ass, subtitle_filter


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("image", type=Path)
    ap.add_argument("audio", type=Path)
    ap.add_argument("srt", type=Path)
    ap.add_argument("out", type=Path)
    a = ap.parse_args()
    a.out.parent.mkdir(parents=True, exist_ok=True)
    vf = (f"scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0xFFF6D6,"
          + subtitle_filter(srt_to_ass(a.srt, a.srt.with_suffix(".ass"))))
    ffmpeg("-loop", "1", "-framerate", "30", "-i", rel(a.image), "-i", rel(a.audio),
           "-vf", vf, "-af", "apad=pad_dur=1.5", "-shortest",
           "-c:v", "libx264", "-tune", "stillimage", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", rel(a.out))
    print("wrote", a.out)


if __name__ == "__main__":
    main()
