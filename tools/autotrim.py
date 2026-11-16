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
    chosen.sort()
    merged = [chosen[0]]
    for start, end in chosen[1:]:  # pieces less than a second apart become one
        if start - merged[-1][1] < 1:
            merged[-1] = (merged[-1][0], end)
        else:
            merged.append((start, end))
    return [(round(x, 2), round(min(y, secs), 2)) for x, y in merged]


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
