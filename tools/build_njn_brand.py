"""Builds NivaJoyNithin's YouTube art from the locked drawing (NivaJoyNithin/brand/joy-and-chicks.html):

    NivaJoyNithin/brand/profile-800.png          channel picture (YouTube shows it as a circle)
    NivaJoyNithin/brand/banner-2560x1440.png     banner (phones show only the middle 1546x423)
    NivaJoyNithin/brand/watermark-150.png        corner badge on every video (see-through)
    NivaJoyNithin/thumbnails/thumbnail-frame.png see-through frame to lay over a video's photo (1280x720)
    NivaJoyNithin/thumbnails/thumbnail-example.png  the frame in use

    resources/python/Scripts/python tools/build_njn_brand.py
"""
import re
import tempfile
from pathlib import Path

from render import render

ROOT = Path(__file__).resolve().parent.parent
CH = ROOT / "NivaJoyNithin"
SRC = (CH / "brand" / "joy-and-chicks.html").read_text(encoding="utf-8")
# The locked symbols (joy, niva, nithin, pfp) live in the first hidden <svg> of the drawing file
DEFS = re.search(r'<svg width="0" height="0".*?</svg>', SRC, re.S).group(0)

FONTS = ('<link href="https://fonts.googleapis.com/css2?family=Baloo+Thambi+2:wght@500;700;800&display=block" '
         'rel="stylesheet">')
NAME = ('<span style="color:#C98316">Niva</span><span style="color:#8A4A22">Joy</span>'
        '<span style="color:#B23A1E">Nithin</span>')
TA = "எங்கள் பண்ணை, எங்கள் வாழ்க்கை"
EN = "Everyday life on our farm"
WARM = "radial-gradient(ellipse at 40% 38%,#FFF9E8 0,#FCE7B0 60%,#F6CF78 100%)"
TRIO = ('<svg viewBox="0 0 380 250" style="width:100%;height:100%">'
        '<use href="#joy" x="102" y="46" width="176" height="191"/>'
        '<use href="#niva" x="30" y="108" width="104" height="122"/>'
        '<use href="#nithin" x="246" y="108" width="104" height="122"/></svg>')


def page(w: int, h: int, body: str, css: str = "") -> str:
    return (f'<!doctype html><html><head><meta charset="utf-8">{FONTS}<style>'
            f'*{{margin:0;padding:0;box-sizing:border-box}}html,body{{width:{w}px;height:{h}px;overflow:hidden;'
            f'background:transparent}}body{{font-family:"Baloo Thambi 2",sans-serif;position:relative}}{css}'
            f'</style></head><body>{DEFS}{body}</body></html>')


def shoot(name: str, out: Path, w: int, h: int, html: str, transparent: bool = False) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        f = Path(tmp) / f"{name}.html"
        f.write_text(html, encoding="utf-8")
        render(f, out, w, h, transparent)


# 1. Channel picture: the locked 400x400 scene, at 800x800
shoot("profile", CH / "brand" / "profile-800.png", 800, 800,
      page(800, 800, '<svg viewBox="0 0 400 400" width="800" height="800"><use href="#pfp"/></svg>'))

# 2. Banner: the name and the family inside the strip phones show (x 507-2053, y 508-931); field and sky around it
hills = ('<svg width="2560" height="1440" viewBox="0 0 2560 1440" style="position:absolute;inset:0">'
         '<g fill="#fff" opacity=".55"><ellipse cx="330" cy="610" rx="90" ry="26"/><ellipse cx="390" cy="590" rx="60" ry="30"/>'
         '<ellipse cx="2230" cy="640" rx="100" ry="28"/><ellipse cx="2290" cy="616" rx="64" ry="32"/></g>'
         '<path d="M0 900Q1280 840 2560 900V1440H0Z" fill="#7DBE62"/>'
         '<path d="M0 990Q1280 930 2560 990V1440H0Z" fill="#5AA34B"/>'
         '<path d="M0 1120Q1280 1060 2560 1120V1440H0Z" fill="#4A8F3E"/>'
         '<g stroke="#5AA34B" stroke-width="5" stroke-linecap="round" fill="none">'
         '<path d="M240 900l-7-20M250 900l3-24M260 900l10-19"/><path d="M2310 892l-7-20M2320 892l3-24M2330 892l10-19"/></g>'
         '<ellipse cx="2190" cy="890" rx="15" ry="20" fill="#E9C9A0"/><ellipse cx="2216" cy="895" rx="13" ry="17" fill="#D9AE7C"/></svg>')
shoot("banner", CH / "brand" / "banner-2560x1440.png", 2560, 1440, page(2560, 1440,
      f'{hills}<div class="safe"><div class="trio">{TRIO}</div><div class="words"><div class="name">{NAME}</div>'
      f'<div class="ta">{TA}</div><div class="en">{EN}</div></div></div>',
      f'body{{background:{WARM}}}.safe{{position:absolute;left:507px;top:508px;width:1546px;height:423px;display:flex;'
      'align-items:center;justify-content:center;gap:30px;padding:0 50px;overflow:hidden}.trio{width:480px;height:316px;flex:none}'
      '.words{margin-top:-50px}.name{font-weight:800;font-size:124px;line-height:1;letter-spacing:-2px}'
      '.ta{font-weight:700;font-size:42px;line-height:1.3;color:#3D7A33;white-space:nowrap}'
      '.en{font-weight:500;font-size:36px;line-height:1.3;color:#6B5040}'))

# 3. Watermark: the channel picture on a disc with a green ring, see-through around it
shoot("watermark", CH / "brand" / "watermark-150.png", 150, 150, page(150, 150,
      '<div class="disc"><svg viewBox="0 0 400 400" width="100%" height="100%"><use href="#pfp"/></svg></div>',
      '.disc{position:absolute;inset:4px;border-radius:50%;overflow:hidden;box-shadow:0 0 0 4px #5AA34B}'), True)

# 4. Thumbnail frame: a green band at the foot and the name badge; the rest stays see-through for the photo
frame = (f'<div class="band"></div><div class="badge"><div class="mini">{TRIO}</div><div class="nm">{NAME}</div></div>')
frame_css = ('.band{position:absolute;left:0;right:0;bottom:0;height:22px;background:#5AA34B}'
             '.badge{position:absolute;right:28px;bottom:8px;display:flex;align-items:center;gap:4px;padding:4px 26px 4px 8px;'
             'background:#FFF9E8;border-radius:999px;border:5px solid #5AA34B}.mini{width:150px;height:99px}'
             '.nm{font-weight:800;font-size:50px;line-height:1;letter-spacing:-1px}')
shoot("frame", CH / "thumbnails" / "thumbnail-frame.png", 1280, 720, page(1280, 720, frame, frame_css), True)

# 5. The frame in use, with a sample headline (the warm field stands in for the video's photo)
shoot("example", CH / "thumbnails" / "thumbnail-example.png", 1280, 720, page(1280, 720,
      '<svg width="1280" height="720" style="position:absolute;inset:0"><path d="M0 560Q640 520 1280 560V720H0Z" fill="#7DBE62"/>'
      '<path d="M0 620Q640 590 1280 620V720H0Z" fill="#5AA34B"/></svg>'
      '<div class="head"><div class="ta2">குஞ்சுகளுக்கு முதல் தீவனம்!</div><div class="en2">First feed for the chicks</div></div>'
      + frame,
      f'body{{background:{WARM}}}{frame_css}.head{{position:absolute;left:44px;top:44px;width:900px}}'
      '.ta2{display:inline;font-weight:800;font-size:78px;line-height:1.35;color:#fff;background:#8A4A22;padding:4px 18px;'
      'box-decoration-break:clone;-webkit-box-decoration-break:clone;border-radius:14px}'
      '.en2{margin-top:18px;display:table;font-weight:700;font-size:44px;color:#3D7A33;background:#FFF9E8;'
      'padding:2px 16px;border-radius:12px}'))
