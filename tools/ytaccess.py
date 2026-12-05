"""YouTube uploads with Merry Frames' Google Cloud, studio by studio (Tenants → each studio → YouTube uploads).

    youtube-grants.json  (top of the link, Merry Frames only)  {"studios": {<id>: {"on": true, "by", "at"}}}

The project laptop (deliver: once a day, and at once through a "yt_access" job when an admin flips the switch) puts
Merry Frames' Google Cloud client into each switched-on studio's space, and takes it away when switched off:

    t/<id>/youtube-access.json   {"client": <the client file>, "since"}   (the laptop working for the studio uses it)
    t/<id>/google-client.json    {"client_id", "kind"}                   (public: the app's Connect button uses it)

A studio's laptop prefers the studio's own client file (its own Google Cloud project, from Downloads) and only then
uses Merry Frames'. A portal laptop never uses Merry Frames' client for a studio that is not switched on. Each studio's
channel account must also be a test user of Merry Frames' Google Cloud app while that app is in Testing.
"""
from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from link import Link

GRANTS, ACCESS, PUBLIC = "youtube-grants.json", "youtube-access.json", "google-client.json"
SHARED = "youtube-client-shared.json"  # top of the link (Merry Frames only): the client, for the admins' app
GRANTED = "granted-client.json"  # the studio's copy on the laptop working for it


def now() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def deliver(base: Link) -> str:
    """Project laptop: each studio gets Merry Frames' client exactly while it is switched on."""
    import youtube
    from tenants import PrefixLink, all_ids
    own = youtube.HOME / "youtube-client.json"
    client = json.loads(own.read_text(encoding="utf-8")) if own.exists() else None
    info = youtube.client_info(own) if client else {}
    if client:  # for the admins' app: flipping the switch hands it out at once, without this laptop
        shared = {"client": client, "public": {"client_id": info.get("client_id", ""), "kind": info.get("kind", "")}}
        if base.read_json(SHARED, None) != shared:
            base.write_json(SHARED, shared)
    grants = (base.read_json(GRANTS, {}) or {}).get("studios") or {}
    on_count, changed = 0, 0
    for t in all_ids(base):
        view = PrefixLink(base, t)
        g = grants.get(t) or {}
        cur = view.read_json(ACCESS, None)
        if g.get("on") and client:
            on_count += 1
            want = {"client": client, "since": g.get("at") or now()}
            if cur != want:
                view.write_json(ACCESS, want)
                changed += 1
            pub = {"client_id": info.get("client_id", ""), "kind": info.get("kind", "")}
            if view.read_json(PUBLIC, None) != pub:
                view.write_json(PUBLIC, pub)
        else:
            for name in (ACCESS, PUBLIC):
                if view.read_json(name, None) is not None:
                    view.delete(name)
                    changed += 1
    if not client:
        return "YouTube uploads: no Google Cloud client on this laptop to share"
    return f"YouTube uploads with Merry Frames' Google Cloud: {on_count} studio(s) switched on, {changed} change(s)"


def sync(link: Link, home: Path) -> bool:
    """The laptop working for a studio: keep its copy of Merry Frames' client in step with the switch. Returns
    whether the studio may use it now."""
    data = link.read_json(ACCESS, None)
    copy = home / GRANTED
    if data and data.get("client"):
        text = json.dumps(data["client"])
        if not copy.exists() or copy.read_text(encoding="utf-8") != text:
            home.mkdir(parents=True, exist_ok=True)
            copy.write_text(text, encoding="utf-8")
        return True
    if copy.exists():
        copy.unlink()  # switched off: uploads with Merry Frames' client stop at once
    return False
