"""The Art studio's laptop side: the channels' art shown in the app, and refinements asked of Claude.

    gallery()               art/<channel>/<file> in the link + art.json: each channel's picture, banner, watermark,
                            thumbnail example, opening, ending and Shorts badge, so the app can show them
    propose(item, request)  Claude (Claude Code on this laptop, only with a subscription) edits a COPY of the item's
                            source; the laptop renders a preview (a picture; for animations also the video)
    apply(proposal)         the copy replaces the source (the old one kept in <channel>/brand/history/) and the
                            channel's art is rebuilt
Items (ITEMS): njn-picture (NivaJoyNithin's drawing: all its pictures and animations follow), and each channel's
opening, ending and Shorts badge (<name>.custom.html, used by tools/build_animations.cjs instead of its template).
The Merry Egg drawing is locked: it is never offered, and Claude is told never to change it.
"""
from __future__ import annotations

import shutil
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

ITEMS: dict[str, dict] = {
    "njn-picture": {"channel": "NivaJoyNithin", "label": "Characters and channel picture", "source": "NivaJoyNithin/brand/joy-and-chicks.html",
                    "size": (1600, 1000), "rebuild": ["njn-pictures", "njn-opening", "njn-ending", "njn-badge"]},
    "njn-opening": {"channel": "NivaJoyNithin", "label": "Opening (3 s)", "anim": ("opening", 3, (1920, 1080))},
    "njn-ending": {"channel": "NivaJoyNithin", "label": "Ending (10 s)", "anim": ("ending", 10, (1920, 1080))},
    "njn-badge": {"channel": "NivaJoyNithin", "label": "Shorts badge (1 s)", "anim": ("short-badge", 1, (1080, 1920))},
    "mf-opening": {"channel": "MerryFarms", "label": "Opening (3 s)", "anim": ("opening", 3, (1920, 1080))},
    "mf-ending": {"channel": "MerryFarms", "label": "Ending (10 s)", "anim": ("ending", 10, (1920, 1080))},
    "mf-badge": {"channel": "MerryFarms", "label": "Shorts badge (1 s)", "anim": ("short-badge", 1, (1080, 1920))},
}
STILLS = ["brand/profile-800.png", "brand/banner-2560x1440.png", "brand/watermark-150.png", "thumbnails/thumbnail-example.png",
          "animations/opening.mp4", "animations/ending.mp4", "animations/short-badge.mp4"]

SYSTEM = ("You refine a family YouTube channel's art. You edit ONE html file in the current folder with the Edit tool, "
          "exactly as asked, and nothing else. Keep it self-contained (no new files, no external images; Google Fonts "
          "links that are already there may stay). Keep the characters recognisable: same animals, same colours unless "
          "the request is about colours, same friendly flat style. Never draw or change the Merry Egg; never use white "
          "birds or election symbols (two leaves, rising sun, hand, lotus). Keep CSS animations in seconds as they are "
          "unless asked. When done, answer in one or two plain sentences saying what you changed.")


def source_of(item: str) -> Path:
    it = ITEMS[item]
    if "source" in it:
        return ROOT / it["source"]
    name = it["anim"][0]
    d = ROOT / it["channel"] / "animations"
    return d / f"{name}.custom.html" if (d / f"{name}.custom.html").exists() else d / f"{name}.html"


def gallery(link) -> dict:
    """Share the current art with the app (only files that changed since the last time)."""
    import json
    old = link.read_json("art.json", {}) or {}
    out = {"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "channels": {}, "items": {
        k: {"channel": v["channel"], "label": v["label"]} for k, v in ITEMS.items()}}
    for ch in ("MerryFarms", "NivaJoyNithin"):
        files = {}
        for rel in STILLS:
            p = ROOT / ch / rel
            if not p.exists():
                continue
            stamp = int(p.stat().st_mtime)
            name = f"art/{ch}/{Path(rel).name}"
            if (old.get("channels", {}).get(ch, {}).get(Path(rel).name) or {}).get("stamp") != stamp:
                link.put_file(p, name)
            files[Path(rel).name] = {"file": name, "stamp": stamp}
        out["channels"][ch] = files
    out["proposals"] = old.get("proposals", [])
    link.write_json("art.json", out)
    return out


def render_preview(item: str, html: Path, work: Path) -> list[Path]:
    """A picture of the page; for animations also the video, at full size."""
    from render import render
    it = ITEMS[item]
    w, h = it.get("size") or it["anim"][2]
    png = work / "preview.png"
    render(html, png, w, h)
    made = [png]
    if "anim" in it:
        mp4 = work / "preview.mp4"
        subprocess.run(["node", str(ROOT / "tools" / "build_animations.cjs"), "--html", str(html), "--out", str(mp4),
                        "--seconds", str(it["anim"][1]), "--size", f"{w}x{h}"], cwd=ROOT, check=True, capture_output=True)
        made.append(mp4)
    return made


def propose(item: str, request: str, work: Path, model: str) -> tuple[str, list[Path], dict]:
    """Claude edits a copy; returns (what Claude says it changed, preview files, usage)."""
    import suggest
    src = source_of(item)
    work.mkdir(parents=True, exist_ok=True)
    copy = work / "art.html"
    shutil.copy2(src, copy)
    rules = ROOT / ITEMS[item]["channel"] / "brand" / "BRAND.md"
    if rules.exists():
        shutil.copy2(rules, work / "BRAND.md")
    prompt = (f"art.html is the {ITEMS[item]['label'].lower()} of the {ITEMS[item]['channel']} channel."
              + (" BRAND.md has the channel's art rules; read it first." if rules.exists() else "")
              + f"\n\nThe family asks:\n{request.strip()}\n\nEdit art.html to do this.")
    said, usage = suggest.run_automatic(work, prompt, model, system=SYSTEM, tools="Read,Edit", sheet=False)
    if copy.read_bytes() == src.read_bytes():
        raise RuntimeError("Claude did not change anything: " + (said or "")[:200])
    return said, render_preview(item, copy, work), usage


def apply(item: str, work: Path) -> str:
    """Put the approved copy in place (keeping the old one) and rebuild the channel's art."""
    it = ITEMS[item]
    copy = work / "art.html"
    hist = ROOT / it["channel"] / "brand" / "history"
    hist.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S")
    if "source" in it:
        dest = ROOT / it["source"]
        shutil.copy2(dest, hist / f"{stamp}-{dest.name}")
        shutil.copy2(copy, dest)
        subprocess.run([str(ROOT / "resources" / "python" / "Scripts" / "python.exe"), str(ROOT / "tools" / "build_njn_brand.py")],
                       cwd=ROOT, check=True, capture_output=True)
        subprocess.run(["node", str(ROOT / "tools" / "build_animations.cjs"), "njn-opening", "njn-ending", "njn-badge"],
                       cwd=ROOT, check=True, capture_output=True)
        return "the characters were replaced and every picture and animation rebuilt"
    name = it["anim"][0]
    d = ROOT / it["channel"] / "animations"
    for old in (d / f"{name}.custom.html", d / f"{name}.mp4"):
        if old.exists():
            shutil.copy2(old, hist / f"{stamp}-{old.name}")
    shutil.copy2(copy, d / f"{name}.custom.html")
    shutil.copy2(work / "preview.mp4", d / f"{name}.mp4")
    return f"the new {it['label'].lower()} is in use"
