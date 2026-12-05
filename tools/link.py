"""The link between the PWA and the laptop workers (docs/app-plan.md, "How the parts talk").

Everything the PWA and the workers share goes through one small interface, so the storage behind it can be
Supabase (option A) or Google Drive (option B) without touching the rest. Implemented so far:

- FolderLink: a folder both sides can see. On a laptop this is Google Drive for desktop's synced
  `G:\\My Drive\\Merry-Farms-App` (the laptop side of option B); any local folder works for testing.
- SupabaseLink (tools/link_supabase.py): the "Merry Farms Studio" Supabase project (option A), used by the app on
  Vercel.

Layout (the same names are used as table/storage keys by the Supabase link):

    laptops/<name>.json                 heartbeat of each worker
    clips.json                          clips by day, with their quality checks (written by workers)
    episodes/<id>/edit.json             the edit
    episodes/<id>/jobs/<job>.json       a request from the PWA and its progress
    episodes/<id>/out/<file>            previews, subtitles, thumbnails for the PWA
    settings.json                       app settings (Claude automatic on/off, default voices …)
"""
from __future__ import annotations  # the `list` method below would hide the built-in in annotations

import json
import os
import shutil
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

STALE_AFTER = 10 * 60  # seconds without a job heartbeat before another laptop may take the job over


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def age(stamp: str | None) -> float:
    if not stamp:
        return float("inf")
    return (datetime.now(timezone.utc) - datetime.fromisoformat(stamp)).total_seconds()


class Link:
    """What every link offers. Paths are relative names like 'episodes/x/edit.json'."""

    def read_json(self, name: str, default=None): ...
    def write_json(self, name: str, data) -> None: ...
    def list(self, prefix: str) -> list[str]: ...
    def put_file(self, local: Path, name: str) -> None: ...
    def get_file(self, name: str, local: Path) -> bool: ...
    def delete(self, name: str) -> None: ...

    # ── built on the above ─────────────────────────────────────────────────────
    def heartbeat(self, laptop: str, **state) -> None:
        self.write_json(f"laptops/{laptop}.json", {"name": laptop, "last_seen": now(), **state})

    def new_job(self, episode: str, kind: str, **params) -> str:
        job = f"{datetime.now():%Y%m%d-%H%M%S}-{kind}-{uuid.uuid4().hex[:4]}"
        self.write_json(f"episodes/{episode}/jobs/{job}.json", {
            "id": job, "episode": episode, "type": kind, "params": params, "state": "queued", "created": now(), "seq": time.time_ns()})
        return job

    def jobs(self) -> list[dict]:
        out = []
        for name in self.list("episodes/"):
            if "/jobs/" in name and name.endswith(".json"):
                j = self.read_json(name)
                if j:
                    j["_name"] = name
                    out.append(j)
        return sorted(out, key=lambda j: (j.get("created", ""), j.get("seq", 0)))

    def claim_next(self, laptop: str, skip: frozenset | set = frozenset()) -> dict | None:
        """Take the oldest waiting job, one whose laptop stopped answering, or one resting until a time now past
        (skip: job types this laptop leaves for another one)."""
        for j in self.jobs():
            if j.get("type") in skip:
                continue
            meant = (j.get("params") or {}).get("laptop")
            if meant and meant != laptop:
                continue  # for another laptop (connecting a channel happens on the laptop someone sits at)
            waiting = j["state"] == "queued"
            abandoned = j["state"] == "running" and age(j.get("heartbeat")) > STALE_AFTER
            rested = j["state"] == "resting" and age(j.get("retry_at")) >= 0
            if waiting or abandoned or rested:
                j.update(state="running", laptop=laptop, claimed=now(), heartbeat=now(), message="starting")
                self.write_json(j["_name"], {k: v for k, v in j.items() if k != "_name"})
                time.sleep(1.5)  # another laptop may have claimed it at the same moment: the last write wins
                again = self.read_json(j["_name"])
                if again and again.get("laptop") == laptop:
                    return j
        return None

    def update_job(self, job: dict, **fields) -> None:
        job.update(fields, heartbeat=now())
        self.write_json(job["_name"], {k: v for k, v in job.items() if k != "_name"})


class FolderLink(Link):
    def __init__(self, root: Path):
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)

    def _p(self, name: str) -> Path:
        return self.root / name

    def read_json(self, name, default=None):
        try:
            return json.loads(self._p(name).read_text(encoding="utf-8"))
        except (FileNotFoundError, json.JSONDecodeError):
            return default

    def write_json(self, name, data):
        p = self._p(name)
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix(p.suffix + ".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
        for attempt in range(20):  # Windows refuses to replace a file another program is reading at that moment
            try:
                os.replace(tmp, p)
                return
            except PermissionError:
                if attempt == 19:
                    raise
                time.sleep(0.1)

    def list(self, prefix):
        base = self._p(prefix)
        if not base.exists():
            return []
        return [p.relative_to(self.root).as_posix() for p in base.rglob("*") if p.is_file() and p.suffix != ".tmp"]

    def put_file(self, local, name):
        p = self._p(name)
        p.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(local, p)

    def get_file(self, name, local):
        p = self._p(name)
        if not p.exists():
            return False
        local.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(p, local)
        return True

    def delete(self, name):
        self._p(name).unlink(missing_ok=True)


def open_link(cfg: dict) -> Link:
    kind = cfg.get("link", "folder")
    if kind == "folder":
        return FolderLink(Path(cfg["link_folder"]))
    if kind == "supabase":
        from link_supabase import SupabaseLink, unprotect
        return SupabaseLink(cfg["supabase_url"], cfg["supabase_key"], cfg["email"], unprotect(cfg["password"]))
    raise ValueError(f"unknown link '{kind}'")
