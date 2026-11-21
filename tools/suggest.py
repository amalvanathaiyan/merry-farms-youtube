"""Ask Claude for a first edit of an episode: clip order and trims, Tamil voice-over lines, titles, description.
Only when someone presses "Suggest" in the app (docs/app-plan.md, "Keeping AI use to a minimum").

Two ways, the same result:
- automatic: Claude Code on this laptop (`claude -p`), kept lean (no tools but Read, a short system prompt), about
  5,000 tokens a request;
- manual: a request pack (`prompt.txt` + one `sheet.jpg` of numbered pictures) to paste into any claude.ai chat, the
  free plan included; the answer is pasted back in the app.

Every request is counted for the usage meter: per episode in `episodes/<id>/claude.json`, per month in
`claude-usage.json`.
"""
import json
import re
import shutil
import subprocess
import time
from pathlib import Path

from common import FONTS, ffmpeg, rel

SYSTEM = ("You help a Tamil family edit short videos about their small farm (chickens, trees, crops, family life) for two YouTube channels. "
          "Answer with one JSON object only, no other text.")

PROMPT = """Two channels get this video: "Merry Farms" (our farm journey, from the first chicks) and "NivaJoyNithin"
(the family channel of Joy, her daughter Niva and her son Nithin). Nobody speaks on camera; the Tamil voice-over is
added by an AI voice, so write it as warm, simple spoken Tamil.

{context}
{library}
The clips, in recording order. Times are seconds. "pictures" are numbered on the picture sheet {sheet_hint}.
{clips}

Make a first edit. Rules:
- "long": landscape clips only (1920×1080 video); "short": portrait clips first, at most 60 s in all. Leave a part out
  if no clip fits it.
- Skip dark or shaky stretches; prefer the "best" stretch of each clip.
- First look closely at every picture: say what is really there (trees, birds, people, work being done) and tell
  the story the pictures show, in order. Do not assume the video follows any plan.
- One voice-over line per segment, about 1.5 Tamil words per second of the segment, so the voice fits the picture,
  and its plain English translation ("line_en", used for the English subtitles).
- Never invent numbers, breeds, names or who did what: use only what you can see and what the notes above say. Put anything the family must fill in square brackets, e.g.
  [எத்தனை] குஞ்சுகள்.
- Titles: Tamil and English, short (Tamil up to 30 characters).
- "music": background music that suits the mood. "track": one file name from the music library below that fits,
  or "" if none does; "mood": a few words (e.g. "calm, warm, morning"); "search": 2–3 simple English words to find
  free music for it (e.g. "calm acoustic guitar").
- "review": 2–5 short notes in English for the family about the clips: what works, what is weak (dark, shaky, too
  long, nothing happening), what to check in the lines, and one idea for the next filming.

Answer with exactly this JSON shape:
{{"long": {{"segments": [{{"src": "...", "in": 0, "out": 0, "line": "...", "line_en": "..."}}]}},
 "short": {{"segments": [{{"src": "...", "in": 0, "out": 0, "line": "...", "line_en": "..."}}]}},
 "title": {{"ta": "...", "en": "..."}},
 "description": {{"merryfarms": "Tamil then English, 2–4 lines", "nivajoynithin": "Tamil then English, 2–4 lines"}},
 "tags": ["...", "..."],
 "thumbnail": {{"segment": 0, "at": 0}},
 "music": {{"track": "", "mood": "...", "search": "..."}},
 "review": ["...", "..."]}}
"""


def picture_sheet(pictures: list[Path], out: Path) -> None:
    """All pictures in one numbered sheet (one image is cheaper to send than many)."""
    cols = min(4, len(pictures))
    rows = -(-len(pictures) // cols)
    font = rel(FONTS / "BalooThambi2.ttf")
    args, chains = [], []
    for i, p in enumerate(pictures):
        args += ["-i", str(p)]
        chains.append(f"[{i}:v]scale=360:360:force_original_aspect_ratio=decrease,pad=360:360:(ow-iw)/2:(oh-ih)/2:"
                      f"color=0x222222,drawtext=fontfile='{font}':text='{i + 1}':x=12:y=8:fontsize=44:fontcolor=white:"
                      f"box=1:boxcolor=0xA8262B:boxborderw=8[p{i}]")
    n = len(pictures)
    blanks = rows * cols - n
    for b in range(blanks):
        chains.append(f"color=c=0x222222:s=360x360:d=1[b{b}]")
    cells = [f"[p{i}]" for i in range(n)] + [f"[b{b}]" for b in range(blanks)]
    layout = "|".join(f"{(k % cols) * 360}_{(k // cols) * 360}" for k in range(len(cells)))
    graph = ";".join(chains) + ";" + "".join(cells) + (
        f"xstack=inputs={len(cells)}:layout={layout}[s]" if len(cells) > 1 else "null[s]")
    ffmpeg(*args, "-filter_complex", graph, "-map", "[s]", "-frames:v", "1", "-q:v", "3", str(out))


def build_request(analyses: list[dict], pictures_dir: Path, req_dir: Path, context: str,
                  library: list[str] | None = None) -> str:
    """Write sheet.jpg and prompt.txt into req_dir; return the prompt. library: the music library's file names (free
    tracks), for Claude to choose background music from."""
    req_dir.mkdir(parents=True, exist_ok=True)
    files, lines, n = [], [], 0
    for a in analyses:
        nums = []
        for pic in a.get("pictures", []):
            files.append(pictures_dir / pic["file"])
            n += 1
            nums.append(f"#{n} at {pic['at']} s")
        clip = {"src": a["src"], "seconds": a["seconds"], "orientation": a.get("orientation"),
                "scenes": a["scenes"], "best": a["best"], "dark": a["dark"], "shaky": a["shaky"],
                "people_speaking": a["speech"], "pictures": nums}
        lines.append(json.dumps(clip, ensure_ascii=False))
    picture_sheet(files, req_dir / "sheet.jpg")
    lib = "Music library (free tracks; the file names say what they are): " + "; ".join(library) if library else \
        "Music library: empty (leave \"track\" empty; the search words still help)."
    prompt = PROMPT.format(context=context.strip() + "\n" if context.strip() else "", library=lib,
                           sheet_hint="(sheet.jpg)", clips="\n".join(lines))
    (req_dir / "prompt.txt").write_text(prompt, encoding="utf-8")
    return prompt


def run_automatic(req_dir: Path, prompt: str, model: str, system: str | None = None, tools: str = "Read",
                  sheet: bool = True) -> tuple[str, dict]:
    """Returns (answer text, usage). Raises Resting when a usage limit was reached."""
    exe = shutil.which("claude")
    if not exe:
        raise RuntimeError("Claude Code is not installed on this laptop")
    full = ("First look at sheet.jpg with the Read tool.\n\n" if sheet else "") + prompt
    t0 = time.time()
    out = subprocess.run([exe, "-p", "--output-format", "json", "--tools", tools, "--allowedTools", tools,
                          "--system-prompt", system or SYSTEM, "--strict-mcp-config", "--no-session-persistence",
                          "--model", model], input=full, cwd=req_dir, capture_output=True, text=True,
                         encoding="utf-8", errors="replace", timeout=600)
    try:
        d = json.loads(out.stdout)
    except json.JSONDecodeError:
        msg = (out.stdout + out.stderr).strip()[-400:]
        if re.search(r"limit|quota|rate", msg, re.I):
            raise Resting(msg)
        raise RuntimeError(f"Claude Code gave no answer: {msg}")
    if d.get("is_error"):
        msg = str(d.get("result") or d.get("api_error_status"))
        if d.get("api_error_status") == 429 or re.search(r"limit|quota", msg, re.I):
            raise Resting(msg)
        raise RuntimeError(f"Claude Code error: {msg}")
    u = d.get("usage", {})
    usage = {"tokens_in": u.get("input_tokens", 0) + u.get("cache_creation_input_tokens", 0)
             + u.get("cache_read_input_tokens", 0), "tokens_out": u.get("output_tokens", 0),
             "cost_usd_list": round(d.get("total_cost_usd", 0), 4), "seconds": round(time.time() - t0, 1),
             "model": next(iter(d.get("modelUsage", {})), model)}
    return d.get("result", ""), usage


class Resting(Exception):
    """Claude's usage limit was reached; try again later."""


def parse_answer(text: str, known_srcs: set[str], durations: dict[str, float], library: list[str] | None = None) -> dict:
    """The JSON object in Claude's answer, checked against the real clips."""
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        raise ValueError("no JSON in the answer")
    s = json.loads(m.group(0))
    for kind in ("long", "short"):
        segs = (s.get(kind) or {}).get("segments") or []
        good = []
        for seg in segs:
            if seg.get("src") not in known_srcs:
                continue
            dur = durations[seg["src"]]
            a = max(0.0, float(seg.get("in", 0)))
            b = min(dur, float(seg.get("out", dur)))
            if b - a >= 1:
                good.append({"src": seg["src"], "in": round(a, 2), "out": round(b, 2),
                             "line": str(seg.get("line", "")).strip(),
                             **({"line_en": str(seg["line_en"]).strip()} if str(seg.get("line_en") or "").strip() else {})})
        if good:
            s[kind] = {"segments": good}
        else:
            s.pop(kind, None)
    m = s.get("music") if isinstance(s.get("music"), dict) else {}
    s["music"] = {k: str(m.get(k) or "").strip()[:120] for k in ("track", "mood", "search")}
    if s["music"]["track"] not in (library or []):  # only a track that is really in the library
        s["music"]["track"] = ""
    s["review"] = [str(x).strip() for x in (s.get("review") or []) if str(x).strip()][:6] if isinstance(s.get("review"), list) else []
    if not s.get("long") and not s.get("short"):
        raise ValueError("the answer has no usable segments")
    return s


def record_usage(link, episode: str, entry: dict) -> None:
    """Add one request to the episode's meter and the month's."""
    ep = link.read_json(f"episodes/{episode}/claude.json", {"requests": []}) or {"requests": []}
    ep["requests"].append(entry)
    ep["total"] = {k: round(sum(r.get(k, 0) for r in ep["requests"]), 4)
                   for k in ("tokens_in", "tokens_out", "cost_usd_list")}
    ep["total"]["requests"] = len(ep["requests"])
    link.write_json(f"episodes/{episode}/claude.json", ep)
    month = entry["at"][:7]
    allm = link.read_json("claude-usage.json", {}) or {}
    m = allm.setdefault(month, {"requests": 0, "automatic": 0, "manual": 0, "tokens_in": 0, "tokens_out": 0,
                                "cost_usd_list": 0})
    m["requests"] += 1
    m[entry["mode"]] += 1
    for k in ("tokens_in", "tokens_out", "cost_usd_list"):
        m[k] = round(m[k] + entry.get(k, 0), 4)
    link.write_json("claude-usage.json", allm)
