"""The laptop worker: picks up jobs from the PWA through the link and does the heavy work (docs/app-plan.md).

    PY tools/worker.py setup [--name "Amal laptop"] [--link-folder "G:/My Drive/Merry-Farms-App"]
    PY tools/worker.py run                 keep working until stopped (heartbeat every 20 s, clip scan every 5 min)
    PY tools/worker.py once                do the waiting jobs, then stop (for testing)
    PY tools/worker.py job <episode> <type> [key=value …]   queue a job, as the PWA will (for testing)
    PY tools/worker.py status              laptops and jobs

Any laptop can run it: its settings live in %LOCALAPPDATA%\\MerryFarmsWorker\\config.json, its working copies in
the same folder; everything shared is in the link. Job types so far:

    scan    refresh clips.json: every clip by day with its checks (also runs by itself every 5 minutes)
    build   fetch the episode's edit.json, build both channels' videos with tools/make_video.py, and put the 720p
            previews, subtitles and thumbnails into the link (episodes/<id>/out/) with episodes/<id>/build.json
"""
import argparse
import json
import os
import platform
import shutil
import subprocess
import sys
import threading
import time
import traceback
from pathlib import Path

import clips
from common import ROOT
from link import Link, now, open_link

VERSION = "0.1"
HOME = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "MerryFarmsWorker"
CONFIG = HOME / "config.json"
HEARTBEAT = 20
SCAN_EVERY = 5 * 60
PY = sys.executable

sys.stdout.reconfigure(encoding="utf-8")


def log(*a) -> None:
    line = f"{time.strftime('%Y-%m-%d %H:%M:%S')} " + " ".join(str(x) for x in a)
    print(line, flush=True)
    HOME.mkdir(parents=True, exist_ok=True)
    with open(HOME / "worker.log", "a", encoding="utf-8") as f:
        f.write(line + "\n")


def load_config() -> dict:
    if not CONFIG.exists():
        sys.exit(f"Not set up on this laptop yet: run  tools/worker.py setup")
    return json.loads(CONFIG.read_text(encoding="utf-8"))


# ── Jobs ─────────────────────────────────────────────────────────────────────
def do_scan(link: Link, job: dict | None, cfg: dict) -> str:
    data = clips.scan(cache=link.read_json("clips.json", {}))
    data.update(scanned_by=cfg["name"], scanned=now())
    link.write_json("clips.json", data)
    n = sum(len(v) for v in data["days"].values())
    return data.get("error") or f"{n} clips in {len(data['days'])} days"


def do_build(link: Link, job: dict, cfg: dict, progress) -> str:
    ep = job["episode"]
    local = HOME / "episodes" / ep
    if not link.get_file(f"episodes/{ep}/edit.json", local / "edit.json"):
        raise RuntimeError("edit.json is missing for this episode")
    cmd = [PY, str(ROOT / "tools" / "make_video.py"), str(local / "edit.json"), "--preview"]
    if job.get("params", {}).get("only"):
        cmd += ["--only", job["params"]["only"]]
    progress("building the videos")
    proc = subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                            encoding="utf-8", errors="replace")
    out_lines = []
    for line in proc.stdout:
        out_lines.append(line.rstrip())
        if line.startswith("wrote"):
            progress(line.strip())
    if proc.wait() != 0:
        raise RuntimeError("make_video failed:\n" + "\n".join(out_lines[-15:]))
    progress("sending previews to the app")
    out = local / "out"
    shared = sorted(p for p in out.iterdir()
                    if p.name.endswith("-preview.mp4") or p.suffix in (".srt", ".png"))
    for p in shared:
        link.put_file(p, f"episodes/{ep}/out/{p.name}")
    old = link.read_json(f"episodes/{ep}/build.json", {}) or {}
    build = {"version": old.get("version", 0) + 1, "built": now(), "laptop": cfg["name"], "job": job["id"],
             "files": [p.name for p in shared],
             "full_quality": {"laptop": cfg["name"], "folder": str(out)}}
    link.write_json(f"episodes/{ep}/build.json", build)
    return f"version {build['version']} ready ({len(shared)} files)"


HANDLERS = {"scan": lambda link, job, cfg, progress: do_scan(link, job, cfg), "build": do_build}


class Worker:
    def __init__(self, cfg: dict):
        self.cfg, self.name = cfg, cfg["name"]
        self.link = open_link(cfg)
        self.job: dict | None = None
        self.lock = threading.Lock()
        self.stop = threading.Event()

    def beat(self) -> None:
        with self.lock:
            j = self.job
            self.link.heartbeat(self.name, state="busy" if j else "idle", job=j and j["id"], version=VERSION,
                                computer=platform.node(), claude=shutil.which("claude") is not None,
                                clips_folder=str(clips.clips_dir() or ""))
            if j:
                self.link.update_job(j)

    def heartbeat_loop(self) -> None:
        while not self.stop.wait(HEARTBEAT):
            try:
                self.beat()
            except Exception as e:  # a sync hiccup must not stop the worker
                log("heartbeat failed:", e)

    def progress(self, msg: str) -> None:
        with self.lock:
            if self.job:
                self.link.update_job(self.job, message=msg)
        log(" ", msg)

    def run_one(self) -> bool:
        job = self.link.claim_next(self.name)
        if not job:
            return False
        with self.lock:
            self.job = job
        log(f"job {job['id']} ({job['type']}, episode {job['episode']})")
        try:
            handler = HANDLERS.get(job["type"])
            if not handler:
                raise RuntimeError(f"this worker (version {VERSION}) cannot do '{job['type']}' jobs yet")
            result = handler(self.link, job, self.cfg, self.progress)
            with self.lock:
                self.link.update_job(job, state="done", finished=now(), message=result)
            log("  done:", result)
        except Exception as e:
            with self.lock:
                self.link.update_job(job, state="failed", finished=now(), message=str(e))
            log("  failed:", e)
            log(traceback.format_exc())
        finally:
            with self.lock:
                self.job = None
        return True

    def scan(self) -> None:
        try:
            log("clip scan:", do_scan(self.link, None, self.cfg))
        except Exception as e:
            log("clip scan failed:", e)

    def run(self, forever: bool) -> None:
        log(f"worker {VERSION} on '{self.name}', link: {self.cfg['link']}")
        self.beat()
        threading.Thread(target=self.heartbeat_loop, daemon=True).start()
        last_scan = 0.0
        try:
            while True:
                if forever and time.time() - last_scan > SCAN_EVERY:
                    self.scan()
                    last_scan = time.time()
                worked = self.run_one()
                if not forever and not worked:
                    break
                if not worked:
                    time.sleep(HEARTBEAT)
        except KeyboardInterrupt:
            log("stopped")
        finally:
            self.stop.set()
            self.link.heartbeat(self.name, state="off", job=None, version=VERSION)


def main() -> None:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("setup")
    s.add_argument("--name", default=platform.node())
    s.add_argument("--link-folder", help="folder both sides see (default: Merry-Farms-App next to the clips)")
    sub.add_parser("run")
    sub.add_parser("once")
    j = sub.add_parser("job")
    j.add_argument("episode")
    j.add_argument("type")
    j.add_argument("params", nargs="*")
    sub.add_parser("status")
    a = ap.parse_args()

    if a.cmd == "setup":
        folder = a.link_folder
        if not folder:
            base = clips.clips_dir()
            if base is None:
                sys.exit("Merry-Farms-Clips not found; pass --link-folder")
            folder = str(base.parent / "Merry-Farms-App")
        HOME.mkdir(parents=True, exist_ok=True)
        cfg = {"name": a.name, "link": "folder", "link_folder": folder}
        CONFIG.write_text(json.dumps(cfg, indent=1), encoding="utf-8")
        print(f"set up as '{a.name}', link folder {folder}\nsettings: {CONFIG}")
        return

    cfg = load_config()
    if a.cmd in ("run", "once"):
        Worker(cfg).run(forever=a.cmd == "run")
    elif a.cmd == "job":
        link = open_link(cfg)
        params = dict(p.split("=", 1) for p in a.params)
        print("queued", link.new_job(a.episode, a.type, **params))
    elif a.cmd == "status":
        link = open_link(cfg)
        for name in link.list("laptops/"):
            l = link.read_json(name)
            print(f"laptop {l['name']}: {l.get('state')}, last seen {l.get('last_seen')}")
        for jb in link.jobs()[-10:]:
            print(f"{jb['id']}  {jb['state']:8} {jb.get('laptop', '')}  {jb.get('message', '')[:80]}")


if __name__ == "__main__":
    main()
