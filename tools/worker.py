"""The laptop worker: picks up jobs from the PWA through the link and does the heavy work (docs/app-plan.md).

    PY tools/worker.py setup [--name "Amal laptop"]          Supabase link (asks the worker password once)
    PY tools/worker.py setup --link folder [--link-folder "G:/My Drive/Merry-Farms-App"]   folder link instead
    PY tools/worker.py run                 keep working until stopped (heartbeat every 20 s, clip scan every 5 min)
    PY tools/worker.py once                do the waiting jobs, then stop (for testing)
    PY tools/worker.py job <episode> <type> [key=value …]   queue a job, as the PWA will (for testing)
    PY tools/worker.py status              laptops and jobs
    PY tools/worker.py install             start the worker by itself at every Windows sign-in (uninstall: undo)

Any laptop can run it: its settings live in %LOCALAPPDATA%\\MerryFarmsWorker\\config.json, its working copies in
the same folder; everything shared is in the link. Job types so far:

    scan    refresh clips.json: every clip by day with its checks (also runs by itself every 5 minutes)
    build   fetch the episode's edit.json, build both channels' videos with tools/make_video.py, and put the 720p
            previews, subtitles and thumbnails into the link (episodes/<id>/out/) with episodes/<id>/build.json
    analyse look at the episode's clips without AI (tools/analyse.py): analysis/<day>/<clip>.json + pictures
    suggest ask Claude for a first edit (tools/suggest.py) -> episodes/<id>/suggestion.json for the app to review.
            Automatic (Claude Code on this laptop) when settings.json says so or params mode=automatic; otherwise,
            or without Claude Code here, a manual request pack in episodes/<id>/claude/<request>/ and the job waits
            for the answer. A reached usage limit makes the job rest for 30 minutes, then retry.
    answer  read the pasted manual answer (episodes/<id>/claude/<request>/answer.txt, params request=...) and
            make the suggestion from it

The episode's clips: episodes/<id>/episode.json {"clips": ["drive:...", ...], "context": "day 10, ..."}, or else the
clips its edit.json uses.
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
import suggest
from analyse import analyse
from common import ROOT, ffmpeg
from link import Link, now, open_link

VERSION = "0.2"
HOME = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "MerryFarmsWorker"
CONFIG = HOME / "config.json"
HEARTBEAT = 20
SCAN_EVERY = 5 * 60
PY = sys.executable

if sys.stdout:
    sys.stdout.reconfigure(encoding="utf-8")


def log(*a) -> None:
    line = f"{time.strftime('%Y-%m-%d %H:%M:%S')} " + " ".join(str(x) for x in a)
    if sys.stdout:
        print(line, flush=True)
    HOME.mkdir(parents=True, exist_ok=True)
    with open(HOME / "worker.log", "a", encoding="utf-8") as f:
        f.write(line + "\n")


def keep_awake(on: bool) -> None:
    """Stop Windows from sleeping while a job runs (the screen may still turn off)."""
    if os.name != "nt":
        return
    import ctypes
    ES_CONTINUOUS, ES_SYSTEM_REQUIRED = 0x80000000, 0x00000001
    ctypes.windll.kernel32.SetThreadExecutionState(ES_CONTINUOUS | (ES_SYSTEM_REQUIRED if on else 0))


TASK = "MerryFarmsWorker"


def install(remove: bool = False) -> None:
    """A Task Scheduler task that runs `worker.py run` without a window at every sign-in of this Windows user."""
    if remove:
        subprocess.run(["schtasks", "/Delete", "/F", "/TN", TASK], check=True)
        print("removed: the worker no longer starts by itself")
        return
    pyw = Path(sys.executable).with_name("pythonw.exe")
    action = f'"{pyw}" "{Path(__file__).resolve()}" run'
    subprocess.run(["schtasks", "/Create", "/F", "/SC", "ONLOGON", "/TN", TASK, "/TR", action, "/RL", "LIMITED"],
                   check=True)
    print(f"installed: the worker starts at every sign-in (task '{TASK}'); start it now with: schtasks /Run /TN {TASK}")


def load_config() -> dict:
    if not CONFIG.exists():
        sys.exit(f"Not set up on this laptop yet: run  tools/worker.py setup")
    return json.loads(CONFIG.read_text(encoding="utf-8"))


# ── Jobs ─────────────────────────────────────────────────────────────────────
def do_scan(link: Link, job: dict | None, cfg: dict) -> str:
    data = clips.scan(cache=link.read_json("clips.json", {}))
    base = clips.clips_dir()
    for day, items in data["days"].items():  # a small picture of each clip, so the app can show what it is
        for c in items:
            if c.get("thumb") or not base:
                continue
            thumb = HOME / "thumbs" / day / (Path(c["name"]).stem + ".jpg")
            try:
                thumb.parent.mkdir(parents=True, exist_ok=True)
                at = min(2.0, (c.get("seconds") or 4) / 2)
                ffmpeg("-ss", f"{at:.2f}", "-i", str(base / day / c["name"]), "-frames:v", "1",
                       "-vf", "scale=320:-2", "-q:v", "5", str(thumb))
                name = f"thumbs/{day}/{thumb.name}"
                link.put_file(thumb, name)
                c["thumb"] = name
            except Exception as e:
                log("  no picture for", c["name"], e)
    data.update(scanned_by=cfg["name"], scanned=now())
    link.write_json("clips.json", data)
    n = sum(len(v) for v in data["days"].values())
    return data.get("error") or f"{n} clips in {len(data['days'])} days"


def do_build(link: Link, job: dict, cfg: dict, progress) -> str:
    ep = job["episode"]
    local = HOME / "episodes" / ep
    edit = link.read_json(f"episodes/{ep}/edit.json")  # JSON is data in every link, not a file
    if not edit:
        progress("making a plain edit (no AI)")
        edit = plain_edit(link, job, progress)
        link.write_json(f"episodes/{ep}/edit.json", edit)
    local.mkdir(parents=True, exist_ok=True)
    (local / "edit.json").write_text(json.dumps(edit, ensure_ascii=False, indent=1), encoding="utf-8")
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


class Outcome(Exception):
    """A job that ends in a state other than done/failed (waiting for an answer, resting)."""

    def __init__(self, state: str, message: str, **fields):
        super().__init__(message)
        self.state, self.message, self.fields = state, message, fields


def episode_clips(link: Link, ep: str) -> tuple[list[str], str]:
    info = link.read_json(f"episodes/{ep}/episode.json", {}) or {}
    srcs = list(info.get("clips", []))
    if not srcs:
        edit = link.read_json(f"episodes/{ep}/edit.json", {}) or {}
        for kind in ("long", "short"):
            for seg in (edit.get(kind) or {}).get("segments", []):
                if seg["src"] not in srcs:
                    srcs.append(seg["src"])
    if not srcs:
        raise RuntimeError("no clips chosen for this episode yet")
    return srcs, info.get("context", "")


def analysis_name(src: str) -> tuple[str, str]:
    day, file = src.split(":", 1)[-1].split("/", 1)
    return day, Path(file).stem


def do_analyse(link: Link, job: dict, cfg: dict, progress) -> str:
    srcs, _ = episode_clips(link, job["episode"])
    for src in srcs:
        day, stem = analysis_name(src)
        name = f"analysis/{day}/{stem}.json"
        if link.read_json(name) and not job.get("params", {}).get("again"):
            continue
        progress(f"looking at {stem}")
        local = HOME / "analysis" / day
        a = analyse(src, local)
        link.write_json(name, a)
        for pic in a["pictures"]:
            link.put_file(local / pic["file"], f"analysis/{day}/{pic['file']}")
    link.write_json(f"episodes/{job['episode']}/analysis.json", {"clips": [list(analysis_name(s)) for s in srcs]})
    return f"{len(srcs)} clips analysed"


def plain_edit(link: Link, job: dict, progress) -> dict:
    """The first edit without AI: every clip once (portrait ones in the Short, landscape ones in the long video),
    the whole clip if it is short, else its best stretch; no voice-over, so the clip keeps its own sound."""
    analyses, _, _ = load_analyses(link, job, progress)
    info = link.read_json(f"episodes/{job['episode']}/episode.json", {}) or {}
    long, short = [], []
    for a in analyses:
        secs = a["seconds"]
        cut = [0, round(secs, 2)] if secs <= 15 else a["best"]
        seg = {"src": a["src"], "in": cut[0], "out": cut[1], "line": ""}
        (short if a.get("orientation") == "portrait" else long).append(seg)
    edit = {"title": {"ta": "", "en": info.get("name", "")}, "voice": {"name": "pallavi", "rate": "+0%"}}
    if long:
        edit["long"] = {"segments": long}
    if short:
        edit["short"] = {"segments": short}
    return edit


def load_analyses(link: Link, job: dict, progress) -> tuple[list[dict], Path, str]:
    srcs, context = episode_clips(link, job["episode"])
    do_analyse(link, {**job, "params": {}}, {}, progress)
    analyses, pics = [], HOME / "pictures" / job["episode"]
    for src in srcs:
        day, stem = analysis_name(src)
        a = link.read_json(f"analysis/{day}/{stem}.json")
        for pic in a["pictures"]:
            link.get_file(f"analysis/{day}/{pic['file']}", pics / pic["file"])
        analyses.append(a)
    return analyses, pics, context


def save_suggestion(link: Link, job: dict, analyses: list[dict], answer: str, usage: dict, mode: str, cfg: dict,
                    request: str) -> str:
    entry = {"request": request, "for": "suggest edit", "mode": mode, "at": now(), "laptop": cfg["name"], **usage}
    suggest.record_usage(link, job["episode"], entry)
    s = suggest.parse_answer(answer, {a["src"] for a in analyses}, {a["src"]: a["seconds"] for a in analyses})
    s.update(made=now(), mode=mode, request=request)
    link.write_json(f"episodes/{job['episode']}/suggestion.json", s)
    parts = [k for k in ("long", "short") if k in s]
    return f"suggestion ready ({', '.join(parts)}); check it in the app"


def do_suggest(link: Link, job: dict, cfg: dict, progress) -> str:
    ep = job["episode"]
    settings = (link.read_json("settings.json", {}) or {}).get("claude", {})
    mode = job.get("params", {}).get("mode") or ("automatic" if settings.get("automatic") else "manual")
    analyses, pics, context = load_analyses(link, job, progress)
    request = job.get("params", {}).get("request") or job["id"]
    req_dir = HOME / "claude" / ep / request
    prompt = suggest.build_request(analyses, pics, req_dir, context)
    if mode == "automatic" and not shutil.which("claude"):
        mode = "manual"
        progress("Claude Code is not on this laptop: preparing a manual request")
    if mode == "manual":
        for f in ("prompt.txt", "sheet.jpg"):
            link.put_file(req_dir / f, f"episodes/{ep}/claude/{request}/{f}")
        link.write_json(f"episodes/{ep}/claude/{request}/prompt.json", {"tokens_est": len(prompt) // 3 + 1600})
        raise Outcome("waiting_for_answer", "copy the request into claude.ai, then paste the answer in the app",
                      request=request)
    progress("asking Claude (automatic)")
    try:
        answer, usage = suggest.run_automatic(req_dir, prompt, settings.get("model", "sonnet"))
    except suggest.Resting as e:
        allm = link.read_json("claude-usage.json", {}) or {}
        retry = time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime(time.time() + 30 * 60))
        allm.setdefault(now()[:7], {})["resting_until"] = retry
        link.write_json("claude-usage.json", allm)
        raise Outcome("resting", f"Claude is resting (usage limit); trying again at {retry[11:16]} UTC. {e}"[:300],
                      retry_at=retry)
    (req_dir / "answer.txt").write_text(answer, encoding="utf-8")
    link.put_file(req_dir / "answer.txt", f"episodes/{ep}/claude/{request}/answer.txt")
    return save_suggestion(link, job, analyses, answer, usage, "automatic", cfg, request)


def do_answer(link: Link, job: dict, cfg: dict, progress) -> str:
    ep, request = job["episode"], job.get("params", {}).get("request")
    if not request:
        raise RuntimeError("which request? (params request=...)")
    local = HOME / "claude" / ep / request / "answer.txt"
    if not link.get_file(f"episodes/{ep}/claude/{request}/answer.txt", local):
        raise RuntimeError("no answer pasted yet")
    analyses, _, _ = load_analyses(link, job, progress)
    answer = local.read_text(encoding="utf-8")
    est = link.read_json(f"episodes/{ep}/claude/{request}/prompt.json") or {}
    usage = {"tokens_in": est.get("tokens_est", 0), "tokens_out": len(answer) // 3, "cost_usd_list": 0,
             "model": "claude.ai (manual)"}
    result = save_suggestion(link, job, analyses, answer, usage, "manual", cfg, request)
    for j in link.jobs():  # the suggest job that waited for this answer is now done
        if j["episode"] == ep and j.get("request") == request and j["state"] == "waiting_for_answer":
            link.update_job(j, state="done", finished=now(), message=result)
    return result


HANDLERS = {"scan": lambda link, job, cfg, progress: do_scan(link, job, cfg), "build": do_build,
            "analyse": do_analyse, "suggest": do_suggest, "answer": do_answer}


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
        keep_awake(True)
        log(f"job {job['id']} ({job['type']}, episode {job['episode']})")
        try:
            handler = HANDLERS.get(job["type"])
            if not handler:
                raise RuntimeError(f"this worker (version {VERSION}) cannot do '{job['type']}' jobs yet")
            result = handler(self.link, job, self.cfg, self.progress)
            with self.lock:
                self.link.update_job(job, state="done", finished=now(), message=result)
            log("  done:", result)
        except Outcome as o:
            with self.lock:
                self.link.update_job(job, state=o.state, message=o.message, **o.fields)
            log(f"  {o.state}:", o.message)
        except Exception as e:
            with self.lock:
                self.link.update_job(job, state="failed", finished=now(), message=str(e))
            log("  failed:", e)
            log(traceback.format_exc())
        finally:
            keep_awake(False)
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
    s.add_argument("--link", choices=["supabase", "folder"], default="supabase")
    s.add_argument("--link-folder", help="folder link: the folder both sides see (default: Merry-Farms-App next to the clips)")
    s.add_argument("--email", help="Supabase: the laptops' user (default merryfarms4u+worker@gmail.com)")
    sub.add_parser("run")
    sub.add_parser("once")
    j = sub.add_parser("job")
    j.add_argument("episode")
    j.add_argument("type")
    j.add_argument("params", nargs="*")
    sub.add_parser("status")
    sub.add_parser("install")
    sub.add_parser("uninstall")
    a = ap.parse_args()

    if a.cmd in ("install", "uninstall"):
        install(remove=a.cmd == "uninstall")
        return

    if a.cmd == "setup" and a.link == "supabase":
        import getpass
        from link_supabase import DEFAULT_EMAIL, DEFAULT_KEY, DEFAULT_URL, SupabaseLink, protect
        email = a.email or DEFAULT_EMAIL
        password = os.environ.get("MF_WORKER_PASSWORD") or getpass.getpass(f"Password of {email} (not shown): ")
        test = SupabaseLink(DEFAULT_URL, DEFAULT_KEY, email, password)
        try:
            test.heartbeat(a.name, state="off", job=None, version=VERSION)
        except Exception as e:
            sys.exit(f"Could not sign in to Supabase as {email}: {e}")
        HOME.mkdir(parents=True, exist_ok=True)
        cfg = {"name": a.name, "link": "supabase", "supabase_url": DEFAULT_URL, "supabase_key": DEFAULT_KEY,
               "email": email, "password": protect(password)}
        CONFIG.write_text(json.dumps(cfg, indent=1), encoding="utf-8")
        print(f"set up as '{a.name}' on Supabase ({email}); the password is stored encrypted for this Windows user")
        print(f"settings: {CONFIG}")
        return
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
