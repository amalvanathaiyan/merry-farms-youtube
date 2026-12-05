"""Builds Seithi Suvadu's art pack (an art-library pack, SeithiSuvadu/pack.json) from the tidy redraw of the
owner's logo (orange #FF9000 circle, black ring, செய்தி over சுவடு; the original is SeithiSuvadu/brand/original.png):

    SeithiSuvadu/brand/logo-1024.png            the logo, see-through around the circle
    SeithiSuvadu/brand/profile-800.png          channel picture (YouTube shows it as a circle)
    SeithiSuvadu/brand/banner-2560x1440.png     banner (phones show only the middle 1546x423)
    SeithiSuvadu/brand/watermark-150.png        corner badge on videos (see-through)
    SeithiSuvadu/thumbnails/thumbnail-frame.png see-through frame over a thumbnail's photo (1280x720)
    SeithiSuvadu/frames/band-long.png           top and bottom bands on long videos (1920x1080, see-through middle)
    SeithiSuvadu/frames/band-short.png          the same on Shorts (1080x1920)
    SeithiSuvadu/frames/bands.json              where the video and the headline go (tools/make_video.py)
    SeithiSuvadu/animations/opening|ending|short-badge.html + .mp4   (4 s, 8 s, 1 s; globe, streaks, rings, ticker)
    SeithiSuvadu/brand/preview.png              everything on one sheet, to show the owner

    resources/python/Scripts/python tools/build_ss_brand.py            (all)
    resources/python/Scripts/python tools/build_ss_brand.py --stills   (pictures only, no animations)
The sounds: tools/sounds.py SeithiSuvadu. Fonts: Noto Sans Tamil (Google Fonts, SIL Open Font License).
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from render import render

ROOT = Path(__file__).resolve().parent.parent
CH = ROOT / "SeithiSuvadu"
ORANGE, INK, BLACK = "#FF9000", "#141414", "#0E0E0E"
FONTS = ('<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Tamil:wght@600;700;800;900&display=block" '
         'rel="stylesheet">')

# The logo, in a 1000x1000 box: the orange disc with a hairline edge, the black ring inside, the two words centred
LOGO = (f'<circle cx="500" cy="500" r="496" fill="{ORANGE}" stroke="{INK}" stroke-width="4"/>'
        f'<circle cx="500" cy="500" r="452" fill="none" stroke="{INK}" stroke-width="15"/>'
        f'<text class="w1" x="500" y="408" text-anchor="middle" font-size="148" font-weight="800" fill="{INK}">செய்தி</text>'
        f'<text class="w2" x="500" y="712" text-anchor="middle" font-size="290" font-weight="900" fill="{INK}" '
        f'textLength="700" lengthAdjust="spacingAndGlyphs">சுவடு</text>')


def logo(size: int, cls: str = "", style: str = "") -> str:
    return (f'<svg class="{cls}" style="{style}" width="{size}" height="{size}" viewBox="0 0 1000 1000">'
            f'<g class="lg">{LOGO}</g></svg>')


# News-channel motion graphics: a turning wireframe globe, light streaks, broadcast rings, a ticker
def globe(size: int, style: str = "", spin: bool = True, alpha: float = .4) -> str:
    """An orange wireframe globe (latitudes, and meridians that turn when spin), tilted a little."""
    lat = "".join(f'<ellipse cx="0" cy="{y}" rx="{(100 ** 2 - y ** 2) ** .5:.1f}" ry="{max(2.0, (100 ** 2 - y ** 2) ** .5 * .16):.1f}"/>'
                  for y in (-70, -40, -12, 18, 46, 74))
    mer = "".join(f'<ellipse class="mer" cx="0" cy="0" rx="100" ry="100" style="animation-delay:{-k * 1.0:.1f}s"/>' if spin else
                  f'<ellipse cx="0" cy="0" rx="{100 * abs(__import__("math").cos(k * 0.52)):.1f}" ry="100"/>' for k in range(6))
    return (f'<svg class="abs" style="{style}" width="{size}" height="{size}" viewBox="-110 -110 220 220">'
            f'<g transform="rotate(-18)" fill="none" stroke="{ORANGE}" stroke-width="1.1" opacity="{alpha}">'
            f'<circle r="100" stroke-width="1.8"/>{lat}{mer}</g></svg>')


def streaks(spots: list[tuple[int, float]], width: int = 700) -> str:
    """Thin light streaks sweeping left to right: (top, start s) each."""
    return "".join(f'<div class="abs" style="left:-{width}px;top:{y}px;width:{width}px;height:{3 if k % 2 else 2}px;'
                   f'background:linear-gradient(90deg,transparent,{ORANGE} 70%,#fff);border-radius:2px;'
                   f'animation:streak 1.1s cubic-bezier(.5,0,.3,1) {at:.2f}s both"></div>' for k, (y, at) in enumerate(spots))


def rings(cx: int, cy: int, r: int, start: float, n: int = 3, gap: float = .35, loop: bool = False) -> str:
    """Broadcast rings pulsing out from a point."""
    how = "infinite" if loop else "forwards"
    return "".join(f'<div class="abs" style="left:{cx - r}px;top:{cy - r}px;width:{2 * r}px;height:{2 * r}px;border-radius:50%;'
                   f'border:4px solid {ORANGE};opacity:0;animation:wave 1.8s ease-out {start + k * gap:.2f}s {how}"></div>'
                   for k in range(n))


TICKER = "செய்தி சுவடு   •   சப்ஸ்கிரைப் செய்யுங்கள்   •   அடுத்த செய்தியில் சந்திப்போம்   •   "


def page(w: int, h: int, body: str, css: str = "", bg: str = "transparent") -> str:
    return (f'<!doctype html><html><head><meta charset="utf-8">{FONTS}<style>'
            f'*{{margin:0;padding:0;box-sizing:border-box}}html,body{{width:{w}px;height:{h}px;overflow:hidden;'
            f'background:{bg}}}body{{font-family:"Noto Sans Tamil",sans-serif;position:relative}}'
            f'.abs{{position:absolute}}text{{font-family:"Noto Sans Tamil",sans-serif}}{css}'
            f'</style></head><body>{body}</body></html>')


def shoot(name: str, out: Path, w: int, h: int, html: str, transparent: bool = False) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        f = Path(tmp) / f"{name}.html"
        f.write_text(html, encoding="utf-8")
        render(f, out, w, h, transparent)


STRIPES = f"repeating-linear-gradient(-55deg,{ORANGE} 0 18px,transparent 18px 46px)"


def stills() -> None:
    (CH / "brand").mkdir(parents=True, exist_ok=True)
    (CH / "brand" / "logo.svg.txt").write_text(
        "<!-- Seithi Suvadu logo (tidy redraw, 1000x1000; text in Noto Sans Tamil) -->\n"
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000">{LOGO}</svg>\n', encoding="utf-8")
    shoot("logo", CH / "brand" / "logo-1024.png", 1024, 1024, page(1024, 1024, logo(1024)), True)
    shoot("profile", CH / "brand" / "profile-800.png", 800, 800,
          page(800, 800, logo(760, "abs", "left:20px;top:20px"), bg=BLACK))
    shoot("watermark", CH / "brand" / "watermark-150.png", 150, 150, page(150, 150, logo(150)), True)
    # banner: everything inside the strip phones show (x 507-2053, y 508-931)
    shoot("banner", CH / "brand" / "banner-2560x1440.png", 2560, 1440, page(2560, 1440, f"""
<div class="abs" style="inset:0;background:radial-gradient(ellipse at 50% 50%,#262626 0,{BLACK} 70%)"></div>
<div class="abs" style="left:0;right:0;top:0;height:150px;background:{STRIPES};opacity:.55"></div>
<div class="abs" style="left:0;right:0;bottom:0;height:150px;background:{STRIPES};opacity:.55"></div>
{globe(760, "left:410px;top:340px", False, .45)}
<div class="abs" style="left:0;right:0;top:930px;height:10px;background:{ORANGE}"></div>
{logo(380, "abs", "left:600px;top:530px")}
<div class="abs" style="left:1030px;top:560px;white-space:nowrap;color:#fff;font-weight:900;font-size:150px;line-height:1.1">
செய்தி <span style="color:{ORANGE}">சுவடு</span></div>
""", bg=BLACK))
    # thumbnail frame: an orange edge, a black strip at the bottom, the logo bottom right
    (CH / "thumbnails").mkdir(parents=True, exist_ok=True)
    shoot("thumb", CH / "thumbnails" / "thumbnail-frame.png", 1280, 720, page(1280, 720, f"""
<div class="abs" style="inset:0;border:10px solid {ORANGE}"></div>
<div class="abs" style="left:0;right:0;bottom:0;height:64px;background:{BLACK};border-top:6px solid {ORANGE}"></div>
{logo(190, "abs", "right:26px;bottom:14px;filter:drop-shadow(0 6px 14px rgba(0,0,0,.5))")}
"""), True)
    # the bands (geometry also in bands.json: make_video fits the video between them on long videos, lays them over
    # it on Shorts, and writes the video's headline in the black band)
    (CH / "frames").mkdir(parents=True, exist_ok=True)
    top, bottom = 84, 140
    shoot("band-long", CH / "frames" / "band-long.png", 1920, 1080, page(1920, 1080, f"""
<div class="abs" style="left:0;right:0;top:0;height:{top}px;background:{ORANGE};border-bottom:5px solid {INK}"></div>
{logo(70, "abs", "left:26px;top:6px")}
<div class="abs" style="left:112px;top:8px;font-weight:900;font-size:44px;line-height:64px;color:{INK};white-space:nowrap">செய்தி சுவடு</div>
<div class="abs" style="right:0;top:0;width:340px;height:{top - 5}px;background:repeating-linear-gradient(-55deg,{INK} 0 14px,transparent 14px 34px);opacity:.9"></div>
<div class="abs" style="left:0;right:0;bottom:0;height:{bottom}px;background:{BLACK};border-top:8px solid {ORANGE}"></div>
<div class="abs" style="left:0;bottom:0;width:270px;height:{bottom - 8}px;background:{ORANGE};clip-path:polygon(0 0,100% 0,82% 100%,0 100%)"></div>
<div class="abs" style="left:22px;bottom:30px;color:{INK};font-weight:900;font-size:46px;line-height:72px">செய்தி</div>
"""), True)
    stop, shead, sbottom = 170, 120, 84
    shoot("band-short", CH / "frames" / "band-short.png", 1080, 1920, page(1080, 1920, f"""
<div class="abs" style="left:0;right:0;top:0;height:{stop}px;background:{ORANGE}"></div>
{logo(134, "abs", "left:34px;top:18px")}
<div class="abs" style="left:190px;top:40px;font-weight:900;font-size:66px;line-height:90px;color:{INK};white-space:nowrap">செய்தி சுவடு</div>
<div class="abs" style="left:0;right:0;top:{stop}px;height:{shead}px;background:{BLACK};border-bottom:6px solid {ORANGE}"></div>
<div class="abs" style="left:0;right:0;bottom:0;height:{sbottom}px;background:{BLACK};border-top:6px solid {ORANGE}"></div>
<div class="abs" style="left:0;right:0;bottom:{sbottom}px;height:0"></div>
"""), True)
    (CH / "frames" / "bands.json").write_text(json.dumps({
        "note": "Seithi Suvadu's bands (tools/build_ss_brand.py). long: the video is fitted between top and bottom "
                "(px of 1920x1080), the sides filled with a blurred copy; short: the bands lie over the video. "
                "headline: where the video's headline is written (x, y: its middle-left or middle; px of the frame).",
        "long": {"top": top, "bottom": bottom,
                 "headline": {"x": 300, "y": 1080 - (bottom - 8) // 2, "align": "left", "size": 54, "max": 46,
                              "color": "#FFFFFF"}},
        "short": {"over": True,
                  "headline": {"x": 540, "y": stop + shead // 2 - 2, "align": "middle", "size": 52, "max": 28, "lines": 2,
                               "color": "#FFFFFF"}},
    }, ensure_ascii=False, indent=1), encoding="utf-8")


ANIM_CSS = """
@keyframes pop{0%{transform:scale(0);opacity:0}60%{transform:scale(1.08);opacity:1}80%{transform:scale(.97)}100%{transform:none;opacity:1}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes step{0%{opacity:0;transform:scale(.3)}25%{opacity:1;transform:scale(1.1)}40%{transform:none}75%{opacity:1}100%{opacity:0}}
@keyframes stamp{0%{transform:scale(2.2);opacity:0}55%{transform:scale(.94);opacity:1}75%{transform:scale(1.03)}100%{transform:none;opacity:1}}
@keyframes drop{from{transform:translateY(-60px);opacity:0}to{transform:none;opacity:1}}
@keyframes ring{from{stroke-dashoffset:2840}to{stroke-dashoffset:0}}
@keyframes shake{0%,100%{transform:none}25%{transform:translate(-8px,4px)}50%{transform:translate(7px,-5px)}75%{transform:translate(-4px,3px)}}
@keyframes wave{0%{transform:scale(.6);opacity:.9}100%{transform:scale(1.7);opacity:0}}
@keyframes wipe{0%{transform:translateX(-130%) skewX(-18deg)}100%{transform:translateX(250%) skewX(-18deg)}}
@keyframes drift{from{transform:translateX(0)}to{transform:translateX(-1400px)}}
@keyframes streak{0%{transform:translateX(0);opacity:0}15%{opacity:1}85%{opacity:1}100%{transform:translateX(2700px);opacity:0}}
@keyframes turn{0%{transform:scaleX(1)}50%{transform:scaleX(0)}100%{transform:scaleX(1)}}
.mer{transform-box:fill-box;transform-origin:50% 50%;animation:turn 6s linear infinite}
@keyframes bob{0%,100%{transform:none}50%{transform:translateY(-10px)}}
@keyframes press{0%,100%{transform:none}50%{transform:scale(.92)}}
.w1,.w2,.ring{transform-box:fill-box;transform-origin:50% 50%}
"""


def animated_logo(size: int, at: float, style: str) -> str:
    """The logo building itself from `at` s: the disc pops, the ring draws, செய்தி drops in, சுவடு stamps down."""
    body = (f'<circle cx="500" cy="500" r="496" fill="{ORANGE}" stroke="{INK}" stroke-width="4"/>'
            f'<circle class="ring" cx="500" cy="500" r="452" fill="none" stroke="{INK}" stroke-width="15" '
            f'stroke-dasharray="2840" style="animation:ring .5s ease-out {at + .2:.2f}s both"/>'
            f'<text class="w1" x="500" y="408" text-anchor="middle" font-size="148" font-weight="800" fill="{INK}" '
            f'style="animation:drop .35s ease-out {at + .55:.2f}s both">செய்தி</text>'
            f'<text class="w2" x="500" y="712" text-anchor="middle" font-size="290" font-weight="900" fill="{INK}" '
            f'textLength="700" lengthAdjust="spacingAndGlyphs" style="animation:stamp .32s ease-in {at + .9:.2f}s both">சுவடு</text>')
    return (f'<div class="abs" style="{style};width:{size}px;height:{size}px">'
            f'<div class="abs" style="inset:0;border-radius:50%;border:10px solid {ORANGE};animation:wave .7s ease-out {at + 1.2:.2f}s forwards;opacity:0"></div>'
            f'<div class="abs" style="inset:0;animation:pop .45s cubic-bezier(.3,1.4,.6,1) {at:.2f}s both,shake .25s linear {at + 1.2:.2f}s">'
            f'<svg width="{size}" height="{size}" viewBox="0 0 1000 1000">{body}</svg></div></div>')


def animations() -> None:
    d = CH / "animations"
    d.mkdir(parents=True, exist_ok=True)
    opening = page(1920, 1080, f"""
<div class="abs" style="inset:0;background:radial-gradient(ellipse at 50% 50%,#242424 0,{BLACK} 70%)"></div>
<div class="abs" style="top:-200px;bottom:-200px;left:0;width:900px;background:{ORANGE};animation:wipe .55s ease-in .0s both"></div>
<div class="abs" style="left:0;right:0;top:0;height:22px;background:{ORANGE};animation:fade .3s ease-out .5s both"></div>
<div class="abs" style="left:0;right:0;bottom:0;height:22px;background:{ORANGE};animation:fade .3s ease-out .5s both"></div>
<div class="abs" style="inset:0;animation:fade .6s ease-out .4s both">{globe(1000, "left:460px;top:40px")}</div>
{streaks([(200, .45), (330, .6), (760, .5), (880, .7), (520, .85), (130, 1.0), (960, 1.05)])}
{rings(960, 540, 300, 2.22, 3, .3)}
{animated_logo(600, 1.35, "left:660px;top:240px")}
""", ANIM_CSS, BLACK)
    ending = page(1920, 1080, f"""
<div class="abs" style="inset:0;background:radial-gradient(ellipse at 30% 50%,#262626 0,{BLACK} 70%)"></div>
{globe(900, "left:10px;top:60px", True, .3)}
{rings(460, 510, 310, 1.0, 3, 1.0, True)}
<div class="abs" style="left:0;right:0;bottom:0;height:112px;background:#000;border-top:6px solid {ORANGE};overflow:hidden">
<div class="abs" style="left:0;top:0;white-space:nowrap;color:#fff;font-weight:700;font-size:44px;line-height:106px;animation:drift 8s linear both">{TICKER * 6}</div></div>
<div class="abs" style="left:0;bottom:0;height:106px;padding:0 40px 0 34px;background:{ORANGE};color:{INK};font-weight:900;font-size:46px;line-height:106px;clip-path:polygon(0 0,100% 0,90% 100%,0 100%)">செய்தி சுவடு</div>
<div class="abs" style="left:150px;top:200px;width:620px;height:620px;animation:bob 3s ease-in-out .8s infinite">
{logo(620, "abs", "left:0;top:0;animation:pop .5s cubic-bezier(.3,1.4,.6,1) .1s both")}</div>
<div class="abs" style="left:860px;top:270px;color:#fff;font-weight:900;font-size:76px;line-height:1.25;white-space:nowrap;animation:drop .45s ease-out .5s both">பார்த்தமைக்கு நன்றி!</div>
<div class="abs" style="left:866px;top:400px;color:{ORANGE};font-weight:700;font-size:50px;white-space:nowrap;animation:fade .4s ease-out .9s both">Thanks for watching</div>
<div class="abs" style="left:860px;top:530px;display:flex;align-items:center;gap:22px;background:{ORANGE};color:{INK};border-radius:60px;padding:16px 46px;font-weight:900;font-size:50px;white-space:nowrap;animation:pop .45s cubic-bezier(.3,1.4,.6,1) 1.3s both,press .3s ease-in-out 2.4s,press .3s ease-in-out 5.4s">
<svg width="46" height="50" viewBox="0 0 24 26"><path fill="{INK}" d="M12 1a2 2 0 0 0-2 2v.6A7 7 0 0 0 5 10.4V16l-2 3v1h18v-1l-2-3v-5.6a7 7 0 0 0-5-6.8V3a2 2 0 0 0-2-2Zm-3 20a3 3 0 0 0 6 0Z"/></svg> சப்ஸ்கிரைப் செய்யுங்கள்</div>
<div class="abs" style="left:866px;top:690px;color:#cfcfcf;font-weight:700;font-size:40px;white-space:nowrap;animation:fade .4s ease-out 1.8s both">அடுத்த செய்தியில் சந்திப்போம்</div>
""", ANIM_CSS, BLACK)
    badge = page(1080, 1920, f"""
<div class="abs" style="inset:0;background:radial-gradient(ellipse at 50% 50%,#262626 0,{BLACK} 70%)"></div>
{globe(1000, "left:40px;top:440px", True, .35)}
{streaks([(500, 0.0), (700, .1), (1350, .05), (1480, .15)], 600)}
{rings(540, 940, 330, .25, 2, .3)}
{logo(640, "abs", "left:220px;top:620px;animation:pop .4s cubic-bezier(.3,1.4,.6,1) .05s both")}
""", ANIM_CSS, BLACK)
    jobs = [("opening", opening, 4, "1920x1080"), ("ending", ending, 8, "1920x1080"), ("short-badge", badge, 1, "1080x1920")]
    for name, html, secs, size in jobs:
        f = d / f"{name}.html"
        f.write_text(html, encoding="utf-8")
        subprocess.run(["node", str(ROOT / "tools" / "build_animations.cjs"), "--html", str(f), "--out", str(d / f"{name}.mp4"),
                        "--seconds", str(secs), "--size", size], check=True, cwd=ROOT)


def preview() -> None:
    """One sheet with everything, for the owner (frames from the animations' last moments)."""
    ff = str(ROOT / "resources" / "ffmpeg" / "ffmpeg.exe")
    shots = CH / "brand" / "preview-parts"
    shots.mkdir(exist_ok=True)
    for name, at in (("opening", 3.9), ("ending", 3.0), ("short-badge", 0.9)):
        mp4 = CH / "animations" / f"{name}.mp4"
        if mp4.exists():
            subprocess.run([ff, "-hide_banner", "-loglevel", "error", "-y", "-ss", str(at), "-i", str(mp4), "-frames:v", "1",
                            str(shots / f"{name}.png")], check=True)
    u = lambda p: p.resolve().as_uri()  # noqa: E731
    checker = "repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/24px 24px"
    cell = lambda src, w, label, bg="#fff": (f'<figure><div style="background:{bg};display:inline-block">'  # noqa: E731
                                            f'<img src="{u(src)}" style="width:{w}px;display:block"></div><figcaption>{label}</figcaption></figure>')
    html = page(2000, 1700, f"""<div style="padding:40px;display:flex;flex-wrap:wrap;gap:34px;align-items:flex-start;font-size:26px">
{cell(CH / "brand" / "original.png", 300, "His original")}
{cell(CH / "brand" / "logo-1024.png", 300, "Tidy logo", checker)}
{cell(CH / "brand" / "profile-800.png", 220, "Channel picture")}
{cell(CH / "brand" / "watermark-150.png", 150, "Corner badge (real size)", "#7a8a96")}
{cell(CH / "brand" / "banner-2560x1440.png", 760, "Banner")}
{cell(CH / "frames" / "band-long.png", 760, "Frames, long video", "#4a6a7a")}
{cell(CH / "frames" / "band-short.png", 230, "Frames, Short", "#4a6a7a")}
{cell(CH / "thumbnails" / "thumbnail-frame.png", 520, "Thumbnail frame", "#4a6a7a")}
{cell(shots / "opening.png", 520, "Opening (end of it)")}
{cell(shots / "ending.png", 520, "Ending")}
{cell(shots / "short-badge.png", 150, "Shorts badge")}
</div>""", "figure{margin:0}figcaption{margin-top:6px;font-weight:700}", "#f4f1ea")
    shoot("preview", CH / "brand" / "preview.png", 2000, 1700, html)
    import shutil
    shutil.rmtree(shots, ignore_errors=True)


if __name__ == "__main__":
    stills()
    if "--stills" not in sys.argv:
        animations()
    preview()
