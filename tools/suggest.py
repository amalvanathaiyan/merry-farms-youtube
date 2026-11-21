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
- Fill the target length with the clips: use most of each clip, skipping only dark, shaky or empty stretches; a
  few long pieces are better than many short cuts. The voice needs time: about 1.5 Tamil words per second.
- First look closely at every picture: say what is really there (trees, birds, people, work being done) and tell
  the story the pictures show, in order. Do not assume the video follows any plan.
- One voice-over line per segment, about 1.5 Tamil words per second of the segment, so the voice fits the picture,
  and its plain English translation ("line_en", used for the English subtitles).
- Never invent numbers, breeds, tree or plant names, names of people, the time of day or who did what: use only
  what you can see and what the family says above. If a fact would help but is not given, leave it out of the
  line (never write square brackets or blanks; every line is spoken as written) and ask for it in "review".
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


def picture_sheet(pictures: list[Path], out: Path, upright: bool = False) -> None:
    """All pictures in one numbered sheet (one image is cheaper to send than many). upright: the cells are tall
    (the clips are mostly upright), so upright pictures are not squeezed into squares."""
    cols = min(5 if upright else 4, len(pictures))
    rows = -(-len(pictures) // cols)
    cw, ch = (288, 512) if upright else (480, 270)
    font = rel(FONTS / "BalooThambi2.ttf")
    args, chains = [], []
    for i, p in enumerate(pictures):
        args += ["-i", str(p)]
        chains.append(f"[{i}:v]scale={cw}:{ch}:force_original_aspect_ratio=decrease,pad={cw}:{ch}:(ow-iw)/2:(oh-ih)/2:"
                      f"color=0x222222,drawtext=fontfile='{font}':text='{i + 1}':x=12:y=8:fontsize=40:fontcolor=white:"
                      f"box=1:boxcolor=0xA8262B:boxborderw=8[p{i}]")
    n = len(pictures)
    blanks = rows * cols - n
    for b in range(blanks):
        chains.append(f"color=c=0x222222:s={cw}x{ch}:d=1[b{b}]")
    cells = [f"[p{i}]" for i in range(n)] + [f"[b{b}]" for b in range(blanks)]
    layout = "|".join(f"{(k % cols) * cw}_{(k // cols) * ch}" for k in range(len(cells)))
    graph = ";".join(chains) + ";" + "".join(cells) + (
        f"xstack=inputs={len(cells)}:layout={layout}[s]" if len(cells) > 1 else "null[s]")
    ffmpeg(*args, "-filter_complex", graph, "-map", "[s]", "-frames:v", "1", "-q:v", "3", str(out))


def more_pictures(a: dict, out_dir: Path) -> list[dict]:
    """More pictures of a clip than the analysis keeps, for Claude to understand it: one every ~5 s, 4 to 8, from
    the clip itself (upright clips stay upright). [] when the clip cannot be read here."""
    import clips
    try:
        src = clips.resolve(a["src"])
        if not src.exists():
            return []
    except Exception:
        return []
    secs = float(a.get("seconds") or 0)
    n = max(4, min(8, round(secs / 5)))
    out_dir.mkdir(parents=True, exist_ok=True)
    stem = re.sub(r"[^\w-]+", "_", Path(a["src"]).stem)
    pics = []
    for k in range(n):
        at = round(secs * (k + 0.5) / n, 2)
        jpg = out_dir / f"{stem}-more-{k:02}.jpg"
        try:
            ffmpeg("-ss", f"{at:.2f}", "-i", str(src), "-frames:v", "1", "-vf", "scale='if(gt(iw,ih),640,-2)':'if(gt(iw,ih),-2,640)'",
                   "-q:v", "4", str(jpg))
            pics.append({"at": at, "path": jpg})
        except Exception:
            continue
    return pics


def build_request(analyses: list[dict], pictures_dir: Path, req_dir: Path, context: str,
                  library: list[str] | None = None, name: str = "", target: dict | None = None,
                  task: str | None = None) -> str:
    """Write sheet.jpg and prompt.txt into req_dir; return the prompt. library: the music library's file names (free
    tracks), for Claude to choose background music from. name: the video's name; target: the lengths chosen."""
    req_dir.mkdir(parents=True, exist_ok=True)
    files, lines, n = [], [], 0
    upright = sum(1 for a in analyses if a.get("orientation") == "portrait") * 2 >= max(1, len(analyses))
    for a in analyses:
        nums = []
        more = more_pictures(a, req_dir / "pictures")
        for pic in more or [{"at": p["at"], "path": pictures_dir / p["file"]} for p in a.get("pictures", [])]:
            files.append(pic["path"])
            n += 1
            nums.append(f"#{n} at {pic['at']} s")
        clip = {"src": a["src"], "seconds": a["seconds"], "orientation": a.get("orientation"),
                "scenes": a["scenes"], "best": a["best"], "dark": a["dark"], "shaky": a["shaky"],
                "people_speaking": a["speech"], "pictures": nums}
        lines.append(json.dumps(clip, ensure_ascii=False))
    picture_sheet(files, req_dir / "sheet.jpg", upright)
    lib = "Music library (free tracks; the file names say what they are): " + "; ".join(library) if library else \
        "Music library: empty (leave \"track\" empty; the search words still help)."
    t = {"short": 40, "long": 240, **(target or {})}
    about = (f'Video name: "{name}". ' if name and not re.match(r"^Video \w", name) else "") + \
        "Clip file names (they may name the subject): " + ", ".join(Path(a["src"]).stem for a in analyses) + ".\n" + \
        f"Target length: the Short about {t['short']} s, the long video about {t['long']} s."
    told = context.strip()
    prompt = PROMPT.format(context=(f"What the family says about this video (true facts, use them):\n{told}\n" if told else
                                    "The family wrote nothing about this video: say only what the pictures clearly show.\n")
                           + about + "\n", library=lib,
                           sheet_hint="(sheet.jpg)", clips="\n".join(lines))
    if task:  # another task than the first edit (a change asked in the chat): the same facts and pictures
        prompt = prompt[:prompt.index("Make a first edit.")] + task
    (req_dir / "prompt.txt").write_text(prompt, encoding="utf-8")
    return prompt


REVISE = """The family is changing this video by talking with you. The video now:
{edit}

The conversation so far:
{chat}

Their new message:
{message}

Change the video as they ask, keeping the rules: lines are warm, simple spoken Tamil, about 1.5 Tamil words per
second of their piece, with a plain English "line_en"; never invent facts (use what they told you and what the
pictures show); never write square brackets or blanks in a line; "short" only from portrait clips, "long" only
from landscape clips; times within each clip. If they only ask a question, answer it and change nothing.

Answer with exactly this JSON shape, putting in "edit" only what changes (a part you give is replaced whole):
{{"reply": "a short answer to them, in the language they wrote in (Tamil or English): what you changed, or why not",
 "edit": {{"short": {{"segments": [{{"src": "...", "in": 0, "out": 0, "line": "...", "line_en": "..."}}]}},
          "long": {{"segments": [...]}}, "title": {{"ta": "...", "en": "..."}},
          "description": {{"merryfarms": "...", "nivajoynithin": "..."}}, "tags": ["..."]}}}}
"""


def revise_task(edit: dict, chat: list[dict], message: str) -> str:
    """The chat task: the video as it is (pieces with their lines, titles, descriptions), what was said, the ask."""
    now = {k: edit[k] for k in ("title", "description", "tags") if edit.get(k)}
    for kind in ("short", "long"):
        segs = (edit.get(kind) or {}).get("segments") or []
        if segs:
            now[kind] = {"segments": [{k: s.get(k) for k in ("src", "in", "out", "line", "line_en") if s.get(k) is not None}
                                      for s in segs]}
    said = "\n".join(f"{'Family' if m.get('role') == 'you' else 'You (Claude)'}: {m.get('text', '')}" for m in chat[-12:]) or "(nothing yet)"
    return REVISE.format(edit=json.dumps(now, ensure_ascii=False, indent=1), chat=said, message=message.strip())


def parse_revision(text: str, known_srcs: set[str], durations: dict[str, float]) -> tuple[str, dict]:
    """(reply, the changed parts) from Claude's answer to a chat message; pieces checked against the real clips."""
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        return text.strip()[:2000], {}
    d = json.loads(m.group(0))
    reply = str(d.get("reply") or "").strip()
    edit = d.get("edit") if isinstance(d.get("edit"), dict) else {}
    out = {}
    for kind in ("long", "short"):
        if kind not in edit:
            continue
        good = []
        for seg in ((edit.get(kind) or {}).get("segments") or []):
            if seg.get("src") not in known_srcs:
                continue
            dur = durations[seg["src"]]
            a, b = max(0.0, float(seg.get("in", 0))), min(dur, float(seg.get("out", dur)))
            if b - a >= 1:
                line = re.sub(r"\s*\[[^\]]*\]\s*", " ", str(seg.get("line", ""))).strip()  # never a blank to speak
                good.append({"src": seg["src"], "in": round(a, 2), "out": round(b, 2), "line": line,
                             **({"line_en": str(seg["line_en"]).strip()} if str(seg.get("line_en") or "").strip() else {})})
        if good:
            out[kind] = {"segments": good}
    if isinstance(edit.get("title"), dict):
        out["title"] = {k: str(v).strip() for k, v in edit["title"].items() if k in ("ta", "en") and str(v).strip()}
    if isinstance(edit.get("description"), dict):
        out["description"] = {k: str(v) for k, v in edit["description"].items()}
    if isinstance(edit.get("tags"), list):
        out["tags"] = [str(x) for x in edit["tags"]][:30]
    return reply or "Done.", out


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
                             "line": re.sub(r"\s*\[[^\]]*\]\s*", " ", str(seg.get("line", ""))).strip(),  # never a blank to speak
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
