"""Content review before a video goes to YouTube: things that could get it age-restricted, demonetised, claimed or
removed, flagged for a person to look at (never fixed or blocked by the laptop on its own).

Without AI (every build):
  words   titles, descriptions, tags, voice lines and on-screen text against a list of words YouTube treats as
          sensitive (injury, blood, death and slaughter of animals, medicines and drugs for animals, weapons,
          shocking or misleading claims), English and Tamil
  flashes rapid flashing (more than 3 big brightness jumps a second), which YouTube asks to warn about
  sound   the clips' own sound is kept somewhere: a reminder that TV, radio or film songs in the background get
          copyright claims
  kids    family videos: YouTube's "made for kids" question must be answered honestly on each upload
With Claude (only when automatic mode is on and a subscription is available): one look at stills from the video and
its text, answered as a short list of concerns.

    PY tools/review.py <video.mp4> <edit.json>      prints the flags as JSON
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from common import FFMPEG  # noqa: E402

WORDS = {
    "injury or blood": r"\b(blood|bleed\w*|wound\w*|injur\w*|gore)\b|ரத்த|இரத்த|காயம்|காயப்",
    "death of animals": r"\b(dead|death|died|dying|kill\w*|slaughter\w*|butcher\w*|culling)\b|இறந்த|இறப்பு|செத்த|சாவு|கொல்|வெட்டு(?:தல்|வது)|அறுப்",
    "illness": r"\b(disease|sick|infect\w*|virus|bird ?flu|ranikhet|coccidiosis)\b|நோய்|வைரஸ்|தொற்று",
    "medicines and drugs": r"\b(antibiotic\w*|steroid\w*|hormone\w*|inject\w*|drug\w*|medicine\w*)\b|மருந்து|ஊசி|ஹார்மோன்",
    "weapons": r"\b(gun|rifle|knife|knives|weapon\w*)\b|துப்பாக்கி|கத்தி",
    "shocking or misleading claims": r"\b(guaranteed|100% profit|get rich|miracle|cure\w*|shocking)\b|உத்தரவாத|அதிசய",
}


def text_flags(edit: dict, extra_words: list[str] | None = None) -> list[dict]:
    texts: list[tuple[str, str]] = []
    t = edit.get("title") or {}
    texts += [("title", t.get("ta", "")), ("title", t.get("en", ""))]
    for ch, d in (edit.get("description") or {}).items():
        texts.append((f"description ({ch})", d))
    texts.append(("tags", ", ".join(edit.get("tags") or [])))
    for kind in ("long", "short"):
        for i, s in enumerate((edit.get(kind) or {}).get("segments", [])):
            texts += [(f"{kind} piece {i + 1} voice line", s.get("line") or ""), (f"{kind} piece {i + 1} text", " ".join([s.get("text") or ""] + [x.get("text") or "" for x in s.get("texts") or []]))]
    out = []
    words = dict(WORDS)
    if extra_words:  # the family's own list (Settings → Content review)
        words["on your own list"] = "|".join(re.escape(w.strip()) for w in extra_words if w.strip())
    for where, text in texts:
        for what, pattern in words.items():
            if not pattern:
                continue
            m = re.search(pattern, text or "", re.I)
            if m:
                out.append({"check": "words", "level": "look", "where": where,
                            "what": f"{what}: “{m.group(0)}”", "why": "YouTube may age-restrict or limit ads on this; "
                            "say it plainly and calmly, or leave it out"})
    return out


def flashes(video: Path, ffmpeg: str = FFMPEG) -> list[dict]:
    """Seconds with more than 3 big jumps in brightness (photosensitive flashing)."""
    cmd = [ffmpeg, "-v", "info", "-i", str(video), "-vf", "scale=160:-2,signalstats,metadata=print:key=lavfi.signalstats.YAVG",
           "-an", "-f", "null", "-"]
    out = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace").stderr
    times, levels = [], []
    for block in re.finditer(r"pts_time:([\d.]+)[^\n]*\n[^\n]*?lavfi\.signalstats\.YAVG=([\d.]+)", out):
        times.append(float(block.group(1)))
        levels.append(float(block.group(2)))
    jumps = [times[i] for i in range(1, len(levels)) if abs(levels[i] - levels[i - 1]) > 40]
    bad = sorted({int(t) for t in jumps if sum(1 for u in jumps if int(u) == int(t)) > 3})
    if not bad:
        return []
    return [{"check": "flashes", "level": "look", "where": ", ".join(f"{s // 60}:{s % 60:02}" for s in bad[:8]),
             "what": "rapid flashing", "why": "flashing can harm people with photosensitive epilepsy; cut it out or "
             "add a warning at the start"}]


def reminders(edit: dict) -> list[dict]:
    out = []
    keeps_sound = any((s.get("clip_volume", 1) or 0) > 0 for k in ("long", "short") for s in (edit.get(k) or {}).get("segments", []))
    if keeps_sound and (edit.get("mix") or {}).get("original", 1) > 0:
        out.append({"check": "sound", "level": "remember", "where": "the clips' own sound",
                    "what": "background sound is kept", "why": "if a TV, radio or film song can be heard, YouTube's "
                    "Content ID will claim the video: listen once, and lower the clip's sound there"})
    out.append({"check": "kids", "level": "remember", "where": "YouTube upload",
                "what": "children on screen", "why": "a video showing children is not automatically \"made for kids\"; "
                "answer YouTube's question honestly, and never show a child's full name, school or home address"})
    return out


CLAUDE_SYSTEM = ("You review family farm videos before they go to YouTube. Look only for things that could get a video "
                 "age-restricted, demonetised, claimed or removed under YouTube's Community Guidelines and advertiser "
                 "guidelines: graphic injury or animal suffering, dead animals, unsafe acts, children's privacy (full "
                 "names, school, address), copyrighted material visible or audible (TV, posters, songs), misleading "
                 "medical or money claims. Answer only with JSON: a list of {\"where\": \"…\", \"what\": \"…\", "
                 "\"why\": \"…\"}, or [] if nothing. Be brief and do not invent problems.")


def claude_flags(video: Path, edit: dict, work: Path, ffmpeg: str = FFMPEG, model: str = "sonnet") -> tuple[list[dict], dict]:
    """One Claude look at 12 stills and the text. Returns (flags, usage)."""
    import suggest
    work.mkdir(parents=True, exist_ok=True)
    for old in work.glob("still-*.jpg"):
        old.unlink()
    dur = float(subprocess.run([ffmpeg.replace("ffmpeg", "ffprobe"), "-v", "error", "-show_entries", "format=duration",
                                "-of", "csv=p=0", str(video)], capture_output=True, text=True).stdout.strip() or 30)
    subprocess.run([ffmpeg, "-v", "error", "-i", str(video), "-vf", f"fps=12/{dur:.2f},scale=480:-2",
                    str(work / "still-%02d.jpg")], capture_output=True)
    suggest.picture_sheet(sorted(work.glob("still-*.jpg")), work / "sheet.jpg")
    lines = [s.get("line") for k in ("long", "short") for s in (edit.get(k) or {}).get("segments", []) if s.get("line")]
    prompt = ("sheet.jpg holds 12 stills from the video, in order.\n\nTitle: " + json.dumps(edit.get("title") or {}, ensure_ascii=False)
              + "\nVoice-over lines: " + json.dumps(lines, ensure_ascii=False)
              + "\nDescriptions: " + json.dumps(edit.get("description") or {}, ensure_ascii=False)[:3000])
    text, usage = suggest.run_automatic(work, prompt, model, system=CLAUDE_SYSTEM)
    m = re.search(r"\[.*\]", text, re.S)
    found = json.loads(m.group(0)) if m else []
    return [{"check": "claude", "level": "look", "where": str(f.get("where", "")), "what": str(f.get("what", "")),
             "why": str(f.get("why", ""))} for f in found if isinstance(f, dict)], usage


def review(video: Path | None, edit: dict, ffmpeg: str = FFMPEG, extra_words: list[str] | None = None) -> list[dict]:
    flags = text_flags(edit, extra_words)
    if video and video.exists():
        flags += flashes(video, ffmpeg)
    return flags + reminders(edit)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    v = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    e = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8")) if len(sys.argv) > 2 else {}
    print(json.dumps(review(v, e), ensure_ascii=False, indent=1))
