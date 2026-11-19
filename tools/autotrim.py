"""Trim long footage tight without AI, from each clip's analysis (tools/analyse.py): keep the moving and speaking parts,
drop dark, shaky and still stretches, and fit a target length. Used by the worker for a video's first edit.

    pieces(analysis, budget)  →  [(in, out), …] in recording order
    plan(analyses, target)    →  the pieces of every clip, sharing the target length by how much good footage each has
    fixes(analysis, a, b)     →  {"stabilize": …, "brighten": …} for the piece a–b (the crisp clean-up it needs)
"""
from analyse import BUSY, DARK

MIN_PIECE, MAX_PIECE = 3, 10  # seconds
TARGETS = {"short": 40, "long": 240}  # default lengths: a Short about 40 s, a long video about 4 minutes


def scores(a: dict) -> list[float]:
    """How worth keeping each second is: movement, nothing if dark or shaky, a bonus where someone speaks."""
    move, light = a["movement"], a["brightness"]
    top = max([m for m, l in zip(move, light) if l >= DARK and m <= BUSY] + [1e-6])
    s = [0.0 if l < DARK or m > BUSY else m / top for m, l in zip(move, light)]
    for start, end in a.get("speech", []):
        for t in range(int(start), min(len(s), int(end) + 1)):
            s[t] = max(s[t], 1.2)
    n = len(s)
    if n > 6:  # the hand on the record button
        s[0] = s[-1] = 0.0
    return s


def runs(s: list[float], floor: float) -> list[tuple[int, int, float]]:
    """Stretches of good seconds, cut into pieces of at most MAX_PIECE, with their average score."""
    out, start = [], None
    for t, v in enumerate(s + [0.0]):
        if v > floor and start is None:
            start = t
        elif v <= floor and start is not None:
            for a in range(start, t, MAX_PIECE):
                b = min(t, a + MAX_PIECE)
                if b - a >= 2:
                    out.append((a, b, sum(s[a:b]) / (b - a)))
            start = None
    return out


def pieces(a: dict, budget: float) -> list[tuple[float, float]]:
    secs = a["seconds"]
    if secs <= max(MIN_PIECE * 2, budget):  # short clip: all of it, minus the first and last half second
        edge = 0.5 if secs > 4 else 0
        return [(round(edge, 2), round(secs - edge, 2))]
    s = scores(a)
    good = runs(s, 0.15 * max(s + [1e-6]))
    good.sort(key=lambda r: r[2], reverse=True)
    chosen, total = [], 0.0
    for start, end, _ in good:
        if total >= budget:
            break
        end = min(end, start + max(MIN_PIECE, budget - total))
        chosen.append((float(start), float(end)))
        total += end - start
    if not chosen:  # nothing moves: the clip's best stretch
        b0, b1 = a["best"]
        chosen = [(float(b0), float(b1))]
    return refine(a, chosen)


SNAP = 0.7       # a boundary this close to a scene change moves onto it
SPEECH_TAIL = 0.3  # a little of the pause after someone stops speaking
JOIN_GAP = 1.5   # pieces closer than this become one
MIN_KEEP = 2.0   # leftovers shorter than this are dropped (unless they are all there is)


def refine(a: dict, chosen: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """Clean cuts, without AI: never in the middle of someone speaking (a piece grows to the whole sentence), on a scene
    change when one is close, pieces close together joined, tiny leftovers dropped."""
    secs = a["seconds"]
    speech = [(float(s), float(e)) for s, e in a.get("speech", [])]
    changes = [float(sc[0]) for sc in a.get("scenes", [])[1:]]
    out = []
    for x, y in sorted(chosen):
        for s, e in speech:
            if s < x < e:
                x = s
            if s < y < e:
                y = min(secs, e + SPEECH_TAIL)
        spoken = any(s < y and x < e for s, e in speech)
        if not spoken:  # (a cut during speech stays at the sentence's edge)
            near = [c for c in changes if abs(c - x) <= SNAP]
            if near:
                x = min(near, key=lambda c: abs(c - x))
            near = [c for c in changes if abs(c - y) <= SNAP and c > x + 1]
            if near:
                y = min(near, key=lambda c: abs(c - y))
        out.append((max(0.0, x), min(secs, y)))
    out.sort()
    merged = [out[0]]
    for x, y in out[1:]:
        if x - merged[-1][1] < JOIN_GAP:
            merged[-1] = (merged[-1][0], max(merged[-1][1], y))
        else:
            merged.append((x, y))
    kept = [p for p in merged if p[1] - p[0] >= MIN_KEEP] or [max(merged, key=lambda p: p[1] - p[0])]
    return [(round(x, 2), round(y, 2)) for x, y in kept]


def usable(a: dict) -> float:
    return max(1.0, sum(1 for v in scores(a) if v > 0))


def plan(analyses: list[dict], target: float) -> list[tuple[dict, float, float]]:
    """Every clip's pieces, in clip order, sharing `target` seconds in proportion to their good footage."""
    total = sum(usable(a) for a in analyses) or 1
    out = []
    for a in analyses:
        budget = max(MIN_PIECE, target * usable(a) / total)
        out += [(a, x, y) for x, y in pieces(a, budget)]
    return out


def fixes(a: dict | None, start: float, end: float) -> dict:
    """The clean-up a piece needs: steadying if it overlaps a shaky stretch for a second or more; lifting if dark."""
    if not a:
        return {}
    shaky = sum(max(0, min(end, b) - max(start, x)) for x, b in a.get("shaky", []))
    light = a["brightness"][int(start):max(int(start) + 1, int(end))]
    out = {}
    if shaky >= 1:
        out["stabilize"] = True
    if light and sum(light) / len(light) < 70:
        out["brighten"] = True
    return out


def short_from_long(segments: list[dict], analyses: dict[str, dict], target: float = 40.0, longest: float = 58.0) -> list[dict]:
    """A Short from a long video's pieces, without AI: in each piece the liveliest 5–8 seconds (a piece with a voice
    line is kept whole, up to 12 s, so the words fit), the best ones until about `target` seconds, in their order.
    Sideways footage is cropped to fill the upright screen ("frame": "fill"; the editor can switch a piece to fit)."""
    picks = []
    for i, seg in enumerate(segments):
        a = analyses.get(seg["src"])
        t_in, t_out = float(seg.get("in", 0)), float(seg.get("out", 0))
        span = t_out - t_in
        if span <= 0.5:
            continue
        if seg.get("line") or seg.get("rec"):
            length = min(span, 12.0)
            start = t_in
        else:
            length = min(span, max(5.0, min(8.0, span)))
            start = t_in
        if a and not seg.get("line"):
            sc = scores(a)
            secs = [sc[int(x)] if int(x) < len(sc) else 0 for x in range(int(t_in), int(t_out))]
            n = max(1, int(length))
            if len(secs) > n:
                best = max(range(len(secs) - n + 1), key=lambda k: sum(secs[k:k + n]))
                start = t_in + best
        value = 0.5
        if a:
            sc = scores(a)
            window = [sc[int(x)] for x in range(int(start), int(start + length)) if int(x) < len(sc)]
            value = sum(window) / len(window) if window else 0
        if seg.get("line") or seg.get("rec"):
            value += 0.5  # the story is in the words
        piece = {**seg, "in": round(start, 2), "out": round(start + length, 2), "frame": "fill"}
        piece.pop("transition", None)
        picks.append((value, i, piece))
    chosen, total = [], 0.0
    for value, i, piece in sorted(picks, key=lambda x: -x[0]):
        span = piece["out"] - piece["in"]
        if total >= target or total + span > longest:
            continue
        chosen.append((i, piece))
        total += span
    return [piece for _, piece in sorted(chosen, key=lambda x: x[0])]


def shorts_from_long(segments: list[dict], analyses: dict[str, dict], count: int = 3, target: float = 35.0,
                     longest: float = 58.0, shortest: float = 15.0) -> list[dict]:
    """Several Shorts from one long video, without AI: the video's timeline is cut into stretches of up to 10 s (so one
    long recording works too), each stretch scored by how lively it is (movement, light, speech; a voice line counts
    extra). The best runs of neighbouring stretches, 15-58 s, that do not overlap become the Shorts, each tightened
    like short_from_long. Returns [{"score": 0-100, "pieces": [...], "at": seconds into the long video}], best first."""
    chunks = []  # (piece, value, start in the long video)
    at = 0.0
    for seg in segments:
        t_in, t_out = float(seg.get("in", 0)), float(seg.get("out", 0))
        if t_out - t_in <= 0.5:
            continue
        a = analyses.get(seg["src"])
        sc = scores(a) if a else []
        talk = bool(seg.get("line") or seg.get("rec"))
        whole = talk and t_out - t_in <= 20  # a short piece with its voice line stays whole (the words fit)
        cuts = [t_in] if whole else [t_in + k * 10.0 for k in range(int((t_out - t_in) // 10.0) + 1) if t_in + k * 10.0 < t_out - 0.5]
        for i, c_in in enumerate(cuts):
            c_out = t_out if whole or i == len(cuts) - 1 else min(t_out, c_in + 10.0)
            window = [sc[int(x)] for x in range(int(c_in), int(c_out)) if int(x) < len(sc)]
            value = (sum(window) / len(window) if window else 0.5) + (0.5 if whole else 0.0)
            piece = {**seg, "in": round(c_in, 2), "out": round(c_out, 2)}
            if not whole:  # a stretch of a long piece: its voice-over belongs to the whole piece, not to this part
                for k in ("line", "rec", "voice_src", "line_en", "line_en_from"):
                    piece.pop(k, None)
            chunks.append((piece, value, at + (c_in - t_in)))
        at += t_out - t_in
    runs = []  # (value, first, last)
    for i in range(len(chunks)):
        total, weighted = 0.0, 0.0
        for j in range(i, len(chunks)):
            span = chunks[j][0]["out"] - chunks[j][0]["in"]
            if total + span > longest * 1.6:  # tightened later to the Short's length
                break
            total += span
            weighted += chunks[j][1] * span
            if total >= max(shortest, target * 1.1) or (j == len(chunks) - 1 and total >= shortest):
                runs.append((weighted / total, i, j))  # tightened by about a fifth below; a short video: what there is
                break
    taken: set[int] = set()
    out = []
    for value, i, j in sorted(runs, key=lambda r: -r[0]):
        if len(out) >= count or any(k in taken for k in range(i, j + 1)):
            continue
        pieces = short_from_long([c[0] for c in chunks[i:j + 1]], analyses, target, longest)
        if sum(p["out"] - p["in"] for p in pieces) < shortest:
            continue
        taken.update(range(i, j + 1))
        out.append({"score": min(100, round(value / 1.7 * 100)), "pieces": pieces, "at": round(chunks[i][2], 1)})
    good = [m for m in out if m["score"] >= 25]  # a dull stretch is not worth a Short just to reach the count
    return good or out[:1]
