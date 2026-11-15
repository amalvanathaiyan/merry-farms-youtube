"""Photograph an HTML page with headless Chrome or Edge, at an exact size.

    resources/python/Scripts/python tools/render.py page.html out.png 1600 2000
"""
import argparse
import os
import subprocess
from pathlib import Path

BROWSERS = [r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"]


def render(html: Path, png: Path, w: int, h: int, transparent: bool = False) -> None:
    browser = next(b for b in BROWSERS if os.path.exists(b))
    png.parent.mkdir(parents=True, exist_ok=True)
    extra = ["--default-background-color=00000000"] if transparent else []
    subprocess.run([browser, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
                    f"--window-size={w},{h}", "--virtual-time-budget=8000", *extra, f"--screenshot={png.resolve()}",
                    html.resolve().as_uri()], check=True, capture_output=True)
    print("wrote", png)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("html", type=Path)
    ap.add_argument("png", type=Path)
    ap.add_argument("w", type=int)
    ap.add_argument("h", type=int)
    a = ap.parse_args()
    render(a.html, a.png, a.w, a.h)
