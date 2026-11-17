"""The YouTube channels (any number), from channels.json; the app's copy in the link wins when the worker passes it.

    load()            → [{"id", "name", "handle", "folder", "colors", "playlist", "hashtags", "tags", "about"}, …]
    by_id()           → {id: channel}
"""
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILE = ROOT / "channels.json"
DEFAULT_COLORS = {"title_bg": "#2F4F5F", "en_fg": "#2F4F5F", "en_bg": "#F7F6F3"}


def load() -> list[dict]:
    """MF_CHANNELS (a JSON file the worker writes from the app's list) or the project's channels.json."""
    path = Path(os.environ["MF_CHANNELS"]) if os.environ.get("MF_CHANNELS") else FILE
    data = json.loads(path.read_text(encoding="utf-8"))
    out = []
    for c in data.get("channels", []):
        c = {**c}
        c.setdefault("name", c["id"])
        c.setdefault("folder", c["id"])
        c["colors"] = {**DEFAULT_COLORS, **(c.get("colors") or {})}
        out.append(c)
    return out


def by_id() -> dict[str, dict]:
    return {c["id"]: c for c in load()}
