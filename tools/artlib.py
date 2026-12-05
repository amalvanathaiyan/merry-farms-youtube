"""The art library: logos, animations and frames that Merry Frames makes for a studio's channel, given only by
Merry Frames' admins (More → Art library), part by part, channel by channel.

A pack is a folder in this project with a pack.json (e.g. SeithiSuvadu/pack.json). Merry Frames' own channels
(MerryFarms, NivaJoyNithin) have one with "own": true: listed with a preview, never given or copied:
    {"id", "name", "colors", "preview": "brand/preview.png",
     "parts": {"logo": [files…], "animations": [files…], "frames": [files…]}}

Platform files (top of the link: only the portal's admins can read or write them):
    art-library.json    the packs and their parts (written by a portal laptop: publish)
    library/<pack>/preview.png
    art-grants.json     {"grants": [{"tenant", "channel", "pack", "parts": ["logo", "animations", "frames"], "by", "at"}]}
                        (written by the admins in the app)

In a studio's space (t/<id>/), written by a portal laptop (deliver), only what was given:
    given-art/<pack>/<file>   the given parts' files
    art-given.json      {"channels": {<channel>: {"pack", "name", "parts", "files": {<file>: <sha1>}}}, "at"}
A studio asks with art-request.json in its own space ({"requests": [{"channel", "parts", "note", "at", "by"}]}).

The studio's laptop (or a portal laptop working for it) downloads its channels' files (fetch) into
<home>/art/<channel>/ and make_video reads only those (MF_ART_DIRS): a channel given nothing gets no opening, ending,
logo or frames, even if its folder names a pack.
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime
from pathlib import Path

from link import Link

ROOT = Path(__file__).resolve().parent.parent
PARTS = ("logo", "animations", "frames")
LIBRARY, GRANTS, GIVEN, REQUESTS = "art-library.json", "art-grants.json", "art-given.json", "art-request.json"


def now() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def sha1(p: Path) -> str:
    return hashlib.sha1(p.read_bytes()).hexdigest()


def packs() -> dict[str, dict]:
    """The packs in this project: folders with a pack.json."""
    out = {}
    for f in sorted(ROOT.glob("*/pack.json")):
        try:
            p = json.loads(f.read_text(encoding="utf-8"))
        except Exception:
            continue
        p["dir"] = f.parent
        p.setdefault("id", f.parent.name)
        out[p["id"]] = p
    return out


def publish(base: Link) -> str:
    """Portal: the library's list and previews, for the admins' page."""
    lib = []
    for pid, p in packs().items():
        parts = {k: [x for x in p.get("parts", {}).get(k, []) if (p["dir"] / x).exists()] for k in PARTS}
        prev = p["dir"] / p.get("preview", "brand/preview.png")
        entry = {"id": pid, "name": p.get("name", pid), "parts": {k: v for k, v in parts.items() if v},
                 "colors": p.get("colors") or {}, **({"own": True} if p.get("own") else {})}
        old = next((x for x in ((base.read_json(LIBRARY, {}) or {}).get("packs") or []) if x.get("id") == pid), {})
        if prev.exists():
            name = f"library/{pid}/preview.png"
            entry["preview"] = name
            entry["preview_sha"] = sha1(prev)
            if old.get("preview_sha") != entry["preview_sha"]:
                base.put_file(prev, name)
        # every part's files online too (library/<pack>/<file>, only Merry Frames can read them), so giving art in
        # the app copies them to the studio at once, without this laptop (web/src/lib/art-give.ts)
        files = {}
        # Merry Frames' own channels (own: true) are shown for reference only: their files never go to the library
        for f in [] if p.get("own") else sorted({x for v in parts.values() for x in v}):
            src = p["dir"] / f
            h = sha1(src)
            if (old.get("files") or {}).get(f, {}).get("sha") != h:
                base.put_file(src, f"library/{pid}/{f}")
            files[f] = {"sha": h, "size": src.stat().st_size}
        if not p.get("own"):
            entry["files"] = files
        # playable previews (tools/build_pack_samples.py): the animations with sound and sample videos, 720p
        media = {}
        for m in sorted((p["dir"] / "previews").glob("*.mp4")) if (p["dir"] / "previews").is_dir() else []:
            h = sha1(m)
            name = f"library/{pid}/preview/{m.name}"
            if (old.get("media") or {}).get(m.stem, {}).get("sha") != h:
                base.put_file(m, name)
            media[m.stem] = {"file": name, "sha": h}
        if media:
            entry["media"] = media
        lib.append(entry)
    data = {"packs": lib}
    old = base.read_json(LIBRARY, {}) or {}
    if {k: v for k, v in old.items() if k != "at"} != data:
        base.write_json(LIBRARY, {**data, "at": now()})
    return f"art library: {len(lib)} pack(s)"


def deliver(base: Link) -> str:
    """Portal: copy each studio exactly the parts it was given (and take away what no longer is)."""
    from tenants import PrefixLink, TENANT1
    all_packs = {k: v for k, v in packs().items() if not v.get("own")}  # never Merry Frames' own channels' art
    grants = (base.read_json(GRANTS, {}) or {}).get("grants") or []
    by_tenant: dict[str, list[dict]] = {}
    for g in grants:
        if g.get("tenant") and g["tenant"] != TENANT1 and g.get("channel") and g.get("pack") in all_packs:
            by_tenant.setdefault(g["tenant"], []).append(g)
    # studios that had art before and now have none get an empty art-given.json too
    from tenants import all_ids
    sent, studios = 0, 0
    for t in all_ids(base):
        if t == TENANT1:
            continue
        view = PrefixLink(base, t)
        old = view.read_json(GIVEN, {}) or {}
        if t not in by_tenant and not (old.get("channels")):
            continue
        studios += 1
        had = {f"given-art/{c['pack']}/{f}": h for c in (old.get("channels") or {}).values() for f, h in (c.get("files") or {}).items()}
        channels, keep = {}, set()
        for g in by_tenant.get(t, []):
            p = all_packs[g["pack"]]
            parts = [x for x in g.get("parts") or [] if x in PARTS]
            files = {}
            for part in parts:
                for f in p.get("parts", {}).get(part, []):
                    src = p["dir"] / f
                    if not src.exists():
                        continue
                    h = sha1(src)
                    name = f"given-art/{g['pack']}/{f}"
                    if had.get(name) != h and name not in keep:
                        view.put_file(src, name)
                        sent += 1
                    keep.add(name)
                    files[f] = h
            channels[g["channel"]] = {"pack": g["pack"], "name": p.get("name", g["pack"]), "parts": parts,
                                      "colors": p.get("colors") or {}, "files": files}
        for name in set(had) - keep:  # taken away
            try:
                view.delete(name)
            except Exception:
                pass
        data = {"channels": channels}
        if {k: v for k, v in old.items() if k != "at"} != data:
            view.write_json(GIVEN, {**data, "at": now()})
    return f"art delivered to {studios} studio(s), {sent} file(s) sent"


OWN = "own-art.json"  # Merry Frames' own channels' art, shared by the project laptop with its other laptops
OWN_GLOBS = ("animations/*.mp4", "sounds/*.wav", "brand/*.png", "thumbnails/*.png", "frames/*.png", "frames/*.json")


def share_own(base: Link) -> str:
    """Project laptop: Merry Frames' own channels' art (each channel's folder in this project) online under
    own-art/<folder>/, so a Merry Frames laptop set up with the setup file makes the same openings, endings and
    thumbnails. Only Merry Frames' people can read it (the top of the link)."""
    chans = (base.read_json("channels.json", {}) or {}).get("channels") or []
    old = (base.read_json(OWN, {}) or {}).get("folders") or {}
    folders, sent = {}, 0
    for c in chans:
        folder = c.get("folder") or c.get("id")
        d = ROOT / folder
        if not folder or not d.is_dir():
            continue
        files = {}
        for pattern in OWN_GLOBS:
            for p in sorted(d.glob(pattern)):
                rel = p.relative_to(d).as_posix()
                h = sha1(p)
                if (old.get(folder) or {}).get(rel) != h:
                    base.put_file(p, f"own-art/{folder}/{rel}")
                    sent += 1
                files[rel] = h
        folders[folder] = files
    if folders != old:
        base.write_json(OWN, {"folders": folders, "at": now()})
    return f"Merry Frames' art shared with its laptops: {len(folders)} channel(s), {sent} file(s) sent"


def fetch_own(base: Link, home: Path) -> int:
    """A Merry Frames laptop set up with the setup file: the channels' art into <app>/<folder>/ (where make_video
    looks for tenant #1's art). Only what changed is downloaded. Returns how many files came down."""
    data = base.read_json(OWN, {}) or {}
    seen = home / OWN
    if seen.exists() and seen.read_text(encoding="utf-8") == json.dumps(data, sort_keys=True) and all(
            (ROOT / folder / rel).exists() for folder, files in (data.get("folders") or {}).items() for rel in files):
        return 0
    n = 0
    for folder, files in (data.get("folders") or {}).items():
        for rel, h in files.items():
            local = ROOT / folder / rel
            if not (local.exists() and sha1(local) == h):
                local.parent.mkdir(parents=True, exist_ok=True)
                base.get_file(f"own-art/{folder}/{rel}", local)
                n += 1
    home.mkdir(parents=True, exist_ok=True)
    seen.write_text(json.dumps(data, sort_keys=True), encoding="utf-8")
    return n


def fetch(link: Link, home: Path) -> dict[str, str]:
    """A studio's laptop: its channels' given art in <home>/art/<channel>/; {channel: folder} for make_video."""
    given = (link.read_json(GIVEN, {}) or {}).get("channels") or {}
    out = {}
    for ch, info in given.items():
        d = home / "art" / ch
        want = info.get("files") or {}
        for f, h in want.items():
            local = d / f
            if not (local.exists() and sha1(local) == h):
                local.parent.mkdir(parents=True, exist_ok=True)
                link.get_file(f"given-art/{info['pack']}/{f}", local)
        if d.exists():  # what was taken away goes from this laptop too
            for local in [x for x in d.rglob("*") if x.is_file()]:
                if local.relative_to(d).as_posix() not in want:
                    local.unlink()
        out[ch] = str(d)
    return out
