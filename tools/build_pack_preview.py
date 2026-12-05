"""One sheet showing a pack's art, for the Art library (<pack>/brand/library-preview.png): the channel picture, the
corner badge (real size), the banner, the thumbnail frame, the top and bottom frames if any, and a moment of the
opening, the ending and the Shorts badge.

    resources/python/Scripts/python tools/build_pack_preview.py MerryFarms NivaJoyNithin
"""
import subprocess
import sys
import tempfile
from pathlib import Path

from render import render

ROOT = Path(__file__).resolve().parent.parent
FFMPEG = ROOT / "resources" / "ffmpeg" / "ffmpeg.exe"
CHECKER = "repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/24px 24px"


def sheet(folder: str) -> Path:
    d = ROOT / folder
    out = d / "brand" / "library-preview.png"
    with tempfile.TemporaryDirectory() as tmp:
        t = Path(tmp)
        stills = []
        for name, at, w in (("opening", 2.6, 520), ("ending", 3.0, 520), ("short-badge", 0.9, 150)):
            mp4 = d / "animations" / f"{name}.mp4"
            if mp4.exists():
                png = t / f"{name}.png"
                subprocess.run([str(FFMPEG), "-hide_banner", "-loglevel", "error", "-y", "-ss", str(at), "-i", str(mp4),
                                "-frames:v", "1", str(png)], check=True)
                stills.append((png, w, {"opening": "Opening", "ending": "Ending", "short-badge": "Shorts badge"}[name]))
        items = [(d / "brand" / "profile-800.png", 220, "Channel picture", "#fff"),
                 (d / "brand" / "watermark-150.png", 150, "Corner badge (real size)", "#7a8a96"),
                 (d / "brand" / "banner-2560x1440.png", 760, "Banner", "#fff"),
                 (d / "thumbnails" / "thumbnail-frame.png", 520, "Thumbnail frame", "#4a6a7a"),
                 (d / "frames" / "band-long.png", 760, "Frames, long video", "#4a6a7a"),
                 (d / "frames" / "band-short.png", 230, "Frames, Short", "#4a6a7a")]
        cells = [(p, w, label, bg) for p, w, label, bg in items if p.exists()] + [(p, w, label, "#fff") for p, w, label in stills]
        body = "".join(f'<figure><div style="background:{bg};display:inline-block"><img src="{p.resolve().as_uri()}" '
                       f'style="width:{w}px;display:block"></div><figcaption>{label}</figcaption></figure>'
                       for p, w, label, bg in cells)
        html = (f'<!doctype html><html><head><meta charset="utf-8"><style>*{{margin:0;padding:0;box-sizing:border-box}}'
                f'html,body{{width:2000px;height:1400px;overflow:hidden;background:#f4f1ea;font-family:sans-serif}}'
                f'figure{{margin:0}}figcaption{{margin-top:6px;font-weight:700;font-size:26px}}</style></head><body>'
                f'<div style="padding:40px;display:flex;flex-wrap:wrap;gap:34px;align-items:flex-start">{body}</div></body></html>')
        page = t / "sheet.html"
        page.write_text(html, encoding="utf-8")
        render(page, out, 2000, 1400)
    return out


if __name__ == "__main__":
    for f in sys.argv[1:]:
        print("wrote", sheet(f))
