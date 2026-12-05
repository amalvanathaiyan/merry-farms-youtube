"""The laptop worker: picks up jobs from the PWA through the link and does the heavy work (docs/app-plan.md).

    PY tools/worker.py setup [--name "Amal laptop"]          Supabase link (asks the worker password once)
    PY tools/worker.py setup --link folder [--link-folder "G:/My Drive/Merry-Farms-App"]   folder link instead
    PY tools/worker.py run                 keep working until stopped (heartbeat every 20 s, clip scan every 5 min)
    PY tools/worker.py once                do the waiting jobs, then stop (for testing)
    PY tools/worker.py job <episode> <type> [key=value …]   queue a job, as the PWA will (for testing)
    PY tools/worker.py status              laptops and jobs
    PY tools/worker.py install             start the worker by itself at every Windows sign-in, and now (uninstall: undo)

Any laptop can run it: its settings live in %LOCALAPPDATA%\\MerryFarmsWorker\\config.json, its working copies in
the same folder; everything shared is in the link. Job types so far:

    scan    take new clips (this laptop's Inbox folder, uploads from the app) into the library, then refresh
            clips.json: every clip by day with its checks (also runs by itself every 5 minutes)
    build   fetch the episode's edit.json and build both channels' videos with tools/make_video.py: by default a
            quick 720p draft, whose previews, subtitles, chapters and thumbnails go into the link (episodes/<id>/out/,
            build.json); with params final=1 the full quality on this laptop (final.json), when marked ready
    analyse look at the episode's clips without AI (tools/analyse.py): analysis/<day>/<clip>.json + pictures
    suggest ask Claude for a first edit (tools/suggest.py) -> episodes/<id>/suggestion.json for the app to review.
            Automatic (Claude Code on this laptop) when settings.json says so or params mode=automatic; otherwise,
            or without Claude Code here, a manual request pack in episodes/<id>/claude/<request>/ and the job waits
            for the answer. A reached usage limit makes the job rest for 30 minutes, then retry.
    storage space used in Drive, the link and on this laptop → storage/<laptop>.json (also every 5 minutes)
    clear   free space for videos already on YouTube (params what=previews|laptop|clips)
    archive copy a video's clips, full-quality files and edit to this laptop's archive, then free Drive and the link
            (one video; or params which=uploaded for all on YouTube). Also automatic: every storage report cleans up
            when the link or Drive passes 80 % (settings.json storage.auto/start), oldest first, only videos already
            on YouTube or archived
    publish send a ready video to YouTube on each channel with a time (tools/youtube.py); also automatic every few
            minutes for ready videos with a time and their full quality (settings youtube.auto)
    unpublish / remove   pause (make private) or delete it on YouTube
    voice   voice one line now for the editor (params text, voice, rate) → episodes/<id>/voice/<hash>.mp3
    answer  read the pasted manual answer (episodes/<id>/claude/<request>/answer.txt, params request=...) and
            make the suggestion from it

The episode's clips: episodes/<id>/episode.json {"clips": ["drive:...", ...], "context": "day 10, ..."}, or else the
clips its edit.json uses.
"""
import quiet  # noqa: F401  (first: no console windows for ffmpeg, python, node)
import argparse
import hashlib
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import threading
import time
import traceback
from pathlib import Path

import autotrim
import clips
import suggest
from analyse import analyse
from common import ROOT, ffmpeg

# the laptop with the whole project (a git clone: the art sources, the art packs, the build tools); a laptop set up
# with the setup file has only the worker. Some jobs need the project: the Art studio's refinements and handing out
# the art library.
PROJECT = (ROOT / ".git").exists()
PROJECT_JOBS = frozenset({"art", "art_deliver", "yt_access"})
YOUTUBE_JOBS = frozenset({"publish", "unpublish"})  # left to a laptop where the studio's channels are connected
from link import Link, now, open_link

VERSION = "3.28"
HOME = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "MerryFarmsWorker"
CONFIG = HOME / "config.json"
HEARTBEAT = 20
IDLE_LOOK = 4  # seconds between quick looks for new jobs when idle (Supabase: one tiny request)
SCAN_EVERY = 5 * 60
PY = sys.executable

if sys.stdout:
    sys.stdout.reconfigure(encoding="utf-8")


def log(*a) -> None:
    line = f"{time.strftime('%Y-%m-%d %H:%M:%S')} " + " ".join(str(x) for x in a)
    if sys.stdout:
        print(line, flush=True)
    home = globals().get("BASE_HOME", HOME)  # one log, whichever tenant is being worked for
    home.mkdir(parents=True, exist_ok=True)
    with open(home / "worker.log", "a", encoding="utf-8") as f:
        f.write(line + "\n")


def keep_awake(on: bool) -> None:
    """Stop Windows from sleeping while a job runs (the screen may still turn off)."""
    if os.name != "nt":
        return
    import ctypes
    ES_CONTINUOUS, ES_SYSTEM_REQUIRED = 0x80000000, 0x00000001
    ctypes.windll.kernel32.SetThreadExecutionState(ES_CONTINUOUS | (ES_SYSTEM_REQUIRED if on else 0))


TASK = "MerryFarmsWorker"


STARTUP = Path(os.environ.get("APPDATA", Path.home())) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup"
SHORTCUT = STARTUP / "Merry Frames worker.lnk"


def install(remove: bool = False) -> None:
    """A shortcut in this Windows user's Startup folder that runs `worker.py run` without a window at every sign-in
    (no admin rights needed; Task Scheduler cannot take paths with an apostrophe, like "Amal's Space"), then starts
    the worker now."""
    if remove:
        SHORTCUT.unlink(missing_ok=True)
        print("removed: the worker no longer starts by itself (a running one stops at sign-out)")
        return
    pyw = Path(sys.executable).with_name("pythonw.exe")
    script = Path(__file__).resolve()
    ps = ("$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:LNK);"
          "$s.TargetPath=$env:PYW;$s.Arguments=('\"'+$env:SCRIPT+'\" run');"
          "$s.WorkingDirectory=$env:ROOT;$s.Description='Merry Frames Studio worker';$s.Save()")
    env = {**os.environ, "LNK": str(SHORTCUT), "PYW": str(pyw), "SCRIPT": str(script), "ROOT": str(ROOT)}
    subprocess.run(["powershell", "-NoProfile", "-Command", ps], env=env, check=True)
    print(f"installed: the worker starts at every sign-in ({SHORTCUT})")
    if not running():
        subprocess.Popen([str(pyw), str(script), "run"], cwd=ROOT, creationflags=0x00000008 | 0x00000200)  # detached
        print("started it now")
    else:
        print("it is already running")


APP_URL = "https://merry-frames-studio.vercel.app"  # where a laptop set up with the setup file updates from
UPDATE_EVERY = 3600
_last_update_check = [0.0]


def _newer(a: str, b: str) -> bool:
    """Is version a newer than version b ("3.21" > "3.9")?"""
    def parts(v: str) -> tuple:
        return tuple(int(x) for x in re.findall(r"\d+", v))
    try:
        return parts(a) > parts(b)
    except ValueError:
        return False


def self_update(base) -> bool:
    """A laptop set up with the setup file (no git): once an hour, between jobs, ask the app which worker version is
    current; when it is newer, download it (signed in, as the setup does), unpack it over the app folder (the tools in
    resources\ and this laptop's settings are kept) and start again. Nobody has to run the setup file again."""
    import io
    import urllib.request
    import zipfile
    if PROJECT or time.time() - _last_update_check[0] < UPDATE_EVERY:
        return False
    _last_update_check[0] = time.time()
    try:
        app = (ROOT / "app-url.txt").read_text(encoding="ascii").strip() if (ROOT / "app-url.txt").exists() else APP_URL
        with urllib.request.urlopen(f"{app}/worker/version.txt", timeout=20) as r:
            latest = r.read().decode("ascii", "replace").strip()
        if not _newer(latest, VERSION):
            return False
        token = base._auth() if hasattr(base, "_auth") else ""
        if not token:
            return False
        log(f"a newer worker is out ({latest}); updating this laptop")
        req = urllib.request.Request(f"{app}/api/worker/code", headers={"authorization": f"Bearer {token}"})
        with urllib.request.urlopen(req, timeout=120) as r:
            data = r.read()
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            names = z.namelist()
            if "tools/worker.py" not in names:
                raise RuntimeError("the download is not a worker")
            z.extractall(ROOT)
        log(f"updated to {latest}; starting again")
        # start the new worker a few seconds after this one has stopped (it frees the file server's port)
        (HOME / "worker.pid").unlink(missing_ok=True)
        py = Path(sys.executable)
        pyw = py.with_name("pythonw.exe") if py.with_name("pythonw.exe").exists() else py
        cmd = f'ping -n 6 127.0.0.1 >nul & start "" "{pyw}" "{ROOT / "tools" / "worker.py"}" run'
        subprocess.Popen(["cmd", "/c", cmd], cwd=str(ROOT), creationflags=0x08000000 | 0x00000008)  # no window, detached
        os._exit(0)
    except Exception as e:
        log("could not update the worker:", e)
        return False


def running() -> bool:
    """Is a worker already running for this Windows user (it writes its process id while it runs)?"""
    try:
        pid = int((HOME / "worker.pid").read_text())
        out = subprocess.run(["tasklist", "/FI", f"PID eq {pid}", "/NH"], capture_output=True, text=True).stdout
        return str(pid) in out
    except (OSError, ValueError):
        return False


def load_config() -> dict:
    if not CONFIG.exists():
        sys.exit(f"Not set up on this laptop yet: run  tools/worker.py setup")
    cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
    if cfg.get("clips_dir"):  # a clips folder chosen on this laptop at setup (else found by name, tools/clips.py)
        os.environ["MF_CLIPS_DIR"] = cfg["clips_dir"]
    return cfg


# ── Jobs ─────────────────────────────────────────────────────────────────────
MUSIC = HOME / "music"  # this laptop's copy of the shared music library
MUSIC_INBOX = Path.home() / "Music" / "Merry Frames Music"
AUDIO = {".mp3", ".m4a", ".aac", ".wav", ".ogg", ".flac"}


def share_music(link: Link) -> list[str]:
    """Tracks dropped in this laptop's Music\\Merry Frames Music folder are shared with every laptop and the app
    (link music/<file>); anything over 50 MB is left out (Supabase's free plan)."""
    MUSIC_INBOX.mkdir(parents=True, exist_ok=True)
    have = {n.split("/", 1)[1] for n in link.list("music/")}
    shared = []
    for f in sorted(MUSIC_INBOX.iterdir()):
        if f.is_file() and f.suffix.lower() in AUDIO and f.name not in have and f.stat().st_size <= 50 * 1024 * 1024:
            try:
                link.put_file(f, f"music/{f.name}")
                MUSIC.mkdir(parents=True, exist_ok=True)
                shutil.copy2(f, MUSIC / f.name)
                shared.append(f.name)
            except Exception as e:
                log("could not share the music", f.name, e)
    return shared


def take_uploads(link: Link) -> list[str]:
    """Videos uploaded in the app (link incoming/<YYYYMMDD>/<file>) go into the library under that day. Big ones come
    in pieces (incoming/<day>/<file>.parts/0001 …): each piece is taken as it arrives (so the online storage stays
    small) and, once done.json says all are sent, joined back into the original file."""
    got = []
    names = link.list("incoming/")
    for name in names:
        parts = name.split("/")
        if len(parts) == 4 and parts[2].endswith(".parts") and parts[3] != "done.json":
            local = HOME / "incoming" / parts[1] / parts[2] / parts[3]
            if local.exists() or link.get_file(name, local):
                link.delete(name)
    for name in names:
        parts = name.split("/")
        if len(parts) == 4 and parts[2].endswith(".parts") and parts[3] == "done.json":
            info = link.read_json(name, {}) or {}
            folder = HOME / "incoming" / parts[1] / parts[2]
            pieces = [folder / f"{k:04d}" for k in range(1, int(info.get("pieces", 0)) + 1)]
            if not pieces or not all(p.exists() for p in pieces):
                continue  # some pieces still on their way
            whole = HOME / "incoming" / parts[1] / parts[2][: -len(".parts")]
            with open(whole, "wb") as out:
                for p in pieces:
                    out.write(p.read_bytes())
            if info.get("size") and whole.stat().st_size != int(info["size"]):
                whole.unlink(missing_ok=True)
                log(f"  {whole.name}: the joined pieces are not the right size; waiting for them to be sent again")
                continue
            clips.file_into_library(whole, parts[1])
            link.delete(name)
            shutil.rmtree(folder, ignore_errors=True)
            got.append(whole.name)
    for name in names:
        parts = name.split("/")
        if len(parts) != 3 or Path(parts[2]).suffix.lower() not in clips.VIDEO | clips.PHOTO:
            continue
        local = HOME / "incoming" / parts[1] / parts[2]
        if link.get_file(name, local):
            clips.file_into_library(local, parts[1])
            link.delete(name)
            got.append(parts[2])
    return got


def do_scan(link: Link, job: dict | None, cfg: dict) -> str:
    new = [p.name for p in clips.take_inbox()] + take_uploads(link) + share_music(link)
    if new:
        log("added to the library:", ", ".join(new))
    data = clips.scan(cache=link.read_json("clips.json", {}))
    base = clips.clips_dir()
    for day, items in data["days"].items():  # a small picture of each clip, so the app can show what it is
        for c in items:
            if c.get("thumb") or not base:
                continue
            thumb = HOME / "thumbs" / day / (Path(c["name"]).stem + ".jpg")
            try:
                thumb.parent.mkdir(parents=True, exist_ok=True)
                at = 0 if c.get("kind") == "photo" else min(2.0, (c.get("seconds") or 4) / 2)
                ffmpeg(*(["-ss", f"{at:.2f}"] if at else []), "-i", str(base / day / c["name"]), "-frames:v", "1",
                       "-vf", "scale=320:-2", "-q:v", "5", str(thumb))
                name = f"thumbs/{day}/{thumb.name}"
                link.put_file(thumb, name)
                c["thumb"] = name
            except Exception as e:
                log("  no picture for", c["name"], e)
    for day, items in data["days"].items():  # small copies for the editor (play the real clip on the phone)
        for c in items:
            if c.get("proxy") or not base:
                continue
            try:
                c["proxy"] = make_proxy(link, base / day / c["name"], day)
            except Exception as e:
                log("  no small copy for", c["name"], e)
    data.update(scanned_by=cfg["name"], scanned=now())
    link.write_json("clips.json", data)
    n = sum(len(v) for v in data["days"].values())
    return data.get("error") or f"{n} clips in {len(data['days'])} days"


def make_proxy(link: Link, clip: Path, day: str) -> str:
    """A 360p copy of a clip (about 1 MB per 20 s) so the editor can play it on a phone; same timing as the clip.
    For a photo, a 720p picture."""
    if clip.suffix.lower() in clips.PHOTO:
        local = HOME / "proxies" / day / (clip.stem + ".jpg")
        local.parent.mkdir(parents=True, exist_ok=True)
        ffmpeg("-i", str(clip), "-frames:v", "1", "-vf", "scale='if(gt(iw,ih),-2,720)':'if(gt(iw,ih),720,-2)'", "-q:v", "4", str(local))
        name = f"proxies/{day}/{local.name}"
        link.put_file(local, name)
        return name
    local = HOME / "proxies" / day / (clip.stem + ".mp4")
    local.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg("-i", str(clip), "-vf", "scale='if(gt(iw,ih),-2,360)':'if(gt(iw,ih),360,-2)',fps=24", "-c:v", "libx264",
           "-preset", "veryfast", "-crf", "30", "-c:a", "aac", "-b:a", "64k", "-ac", "1", "-movflags", "+faststart",
           str(local))
    name = f"proxies/{day}/{local.name}"
    link.put_file(local, name)
    return name


def do_voice(link: Link, job: dict, cfg: dict, progress) -> str:
    """Voice one line now, so it can be heard in the editor before building (params text, voice, rate).
    mine=1: in the studio's trained voice (My voice), the line or, with rec=<rec/file>, a recording of the piece."""
    import make_video
    params = job.get("params", {})
    text = (params.get("text") or "").strip()
    work = HOME / "voices-lines"
    work.mkdir(parents=True, exist_ok=True)
    if params.get("mine") == "1":
        return voice_preview_mine(link, job, params, text, work, progress)
    if not text:
        raise RuntimeError("no line to voice")
    mp3, secs = make_video.voice_line(text, {"name": params.get("voice", "pallavi"), "rate": params.get("rate", "+0%")}, work)
    name = f"episodes/{job['episode']}/voice/{mp3.name}"
    link.put_file(mp3, name)
    remember_voices(link, job["episode"], {mp3.name: round(secs, 2)})
    job["voice_file"] = name
    job["voice_seconds"] = round(secs, 2)
    return f"{secs:.1f} s of voice"


def voice_preview_mine(link: Link, job: dict, params: dict, text: str, work: Path, progress) -> str:
    """The editor's "In my voice": the same conversion a build makes (so the build reuses it), sent as a small m4a.
    params who = the voice (default: the video's, else the first trained one)."""
    import make_video
    import myvoice
    ep = job["episode"]
    who = params.get("who") or pick_voice(link, ep)
    if not who or not myvoice.model(HOME, who):
        who = pick_voice(link)  # the chosen voice was deleted: the first trained one
    if not who or not myvoice.model(HOME, who):
        raise RuntimeError("that voice is not trained on this laptop yet (My voice)")
    if params.get("rec"):
        src = HOME / "episodes" / ep / "rec" / Path(params["rec"]).name
        if not (src.exists() or link.get_file(f"episodes/{ep}/{params['rec']}", src)):
            raise RuntimeError("the recording was not found")
    else:
        if not text:
            raise RuntimeError("no line to voice")
        src, _ = make_video.voice_line(text, {"name": params.get("voice", "pallavi"), "rate": params.get("rate", "+0%")}, work)
    dst = myvoice.cached(HOME, who, src)
    if not dst.exists():
        progress("turning it into the trained voice (the model loads first: about half a minute)")
    done = myvoice.convert_many(HOME, who, [(src, dst)], progress)
    if not done:
        raise RuntimeError("it could not be turned into the trained voice")
    m4a = mine_m4a(done[str(src)], work / f"{who}-{dst.stem}.m4a")
    name = f"episodes/{ep}/voice/{m4a.name}"
    link.put_file(m4a, name)
    job["voice_file"] = name
    secs = make_video.duration(m4a)
    job["voice_seconds"] = round(secs, 2)
    remember_mine(link, ep, who, {(params["rec"] if params.get("rec") else src.name): {"file": name, "seconds": round(secs, 2)}})
    return f"{secs:.1f} s in the trained voice"


def remember_voices(link: Link, ep: str, add: dict) -> None:
    """episodes/<id>/voice/index.json: every voiced line's file and length, for the editor's whole-video preview."""
    index = link.read_json(f"episodes/{ep}/voice/index.json", {}) or {}
    index.update(add)
    link.write_json(f"episodes/{ep}/voice/index.json", index)


def do_voice_all(link: Link, job: dict, cfg: dict, progress) -> str:
    """voice_all: voice every written line of the video (the app's voice) that is not voiced yet, so the editor can
    play the whole video with its voices before any build."""
    import make_video
    ep = job["episode"]
    edit = link.read_json(f"episodes/{ep}/edit.json") or {}
    voice = edit.get("voice") or {}
    index = link.read_json(f"episodes/{ep}/voice/index.json", {}) or {}
    lines = []
    for kind in ("long", "short"):
        for seg in (edit.get(kind) or {}).get("segments", []):
            line = (seg.get("line") or "").strip()
            if line and seg.get("voice_src") != "none" and line not in lines:
                lines.append(line)
    work = HOME / "voices-lines"
    work.mkdir(parents=True, exist_ok=True)
    made = {}
    for n, line in enumerate(lines, 1):
        progress(f"voicing line {n} of {len(lines)}")
        mp3, secs = make_video.voice_line(line, voice, work)
        if mp3.name in index:
            continue
        link.put_file(mp3, f"episodes/{ep}/voice/{mp3.name}")
        made[mp3.name] = round(secs, 2)
    if made:
        remember_voices(link, ep, made)
    mine = ""
    if voice.get("mine") in ("app", "all"):
        try:
            mine = "; " + mine_previews(link, ep, edit, progress)
        except Exception as e:  # the app voice lines are there anyway
            log("trained-voice previews failed:", e)
            mine = "; the trained voice could not be made this time"
    return f"{len(made)} line(s) voiced, {len(lines) - len(made)} already were" + mine


def remember_mine(link: Link, ep: str, who: str, add: dict) -> None:
    """episodes/<id>/voice/mine.json: per voice, the trained-voice copy of each line (key: the app voice file name)
    or recording (key: rec/<file>), with the model it was made with, for the editor's whole-video preview."""
    import myvoice
    m = myvoice.model(HOME, who) or {}
    index = link.read_json(f"episodes/{ep}/voice/mine.json", {}) or {}
    entry = index.get(who) or {}
    if entry.get("trained") != m.get("trained"):  # retrained since: the old copies no longer match
        entry = {"trained": m.get("trained"), "files": {}}
    entry.setdefault("files", {}).update(add)
    index[who] = entry
    link.write_json(f"episodes/{ep}/voice/mine.json", index)


def mine_m4a(src: str, out: Path) -> Path:
    import myvoice
    if not out.exists():
        subprocess.run([str(myvoice.FFMPEG), "-y", "-loglevel", "error", "-i", src, "-af", "highpass=f=70,dynaudnorm=f=200:g=11",
                        "-c:a", "aac", "-b:a", "128k", str(out)], check=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    return out


def mine_previews(link: Link, ep: str, edit: dict, progress) -> str:
    """Every app voice line (and, with "all", every recording) of the video in the chosen trained voice, in one go
    (the model loads once), for the editor's whole-video preview; the build reuses the same copies."""
    import make_video
    import myvoice
    v = edit.get("voice") or {}
    who = v.get("who")
    if not who or not myvoice.model(HOME, who):
        who = pick_voice(link)
    if not who or not myvoice.model(HOME, who):
        return "no trained voice on this laptop yet"
    have = ((link.read_json(f"episodes/{ep}/voice/mine.json", {}) or {}).get(who) or {})
    if have.get("trained") != (myvoice.model(HOME, who) or {}).get("trained"):
        have = {}
    work = HOME / "voices-lines"
    work.mkdir(parents=True, exist_ok=True)
    todo = {}  # key → source file
    for kind in ("long", "short"):
        for seg in (edit.get(kind) or {}).get("segments", []):
            if seg.get("voice_src") == "none":
                continue
            if seg.get("rec") and (seg.get("voice_src") in (None, "recorded")):
                if v.get("mine") != "all":
                    continue
                key = seg["rec"]
                src = HOME / "episodes" / ep / "rec" / Path(seg["rec"]).name
                if not (src.exists() or link.get_file(f"episodes/{ep}/{seg['rec']}", src)):
                    continue
            elif (seg.get("line") or "").strip():
                src, _ = make_video.voice_line(seg["line"].strip(), v, work)
                key = src.name
            else:
                continue
            if key not in (have.get("files") or {}):
                todo[key] = src
    if not todo:
        return "every line is in the trained voice already"
    pairs = [(src, myvoice.cached(HOME, who, src)) for src in todo.values()]
    progress(f"turning {len(pairs)} line(s) into the trained voice")
    done = myvoice.convert_many(HOME, who, pairs, progress)
    add = {}
    for key, src in todo.items():
        if str(src) in done:
            out = mine_m4a(done[str(src)], work / f"{who}-{Path(done[str(src)]).stem}.m4a")
            name = f"episodes/{ep}/voice/{out.name}"
            link.put_file(out, name)
            add[key] = {"file": name, "seconds": round(make_video.duration(out), 2)}
    if add:
        remember_mine(link, ep, who, add)
    return f"{len(add)} line(s) in the trained voice" + (f", {len(todo) - len(add)} could not be made" if len(add) < len(todo) else "")


FOOTER = "© {year} Merry Frames. All rights reserved. Please do not re-upload."
def sync_channels(link: Link) -> list[dict]:
    """The channel list: the app's copy in the link (channels.json) when there is one, else the project's file, which
    is then shared with the app. Written for make_video and youtube.py as MF_CHANNELS."""
    import channels
    data = link.read_json("channels.json")
    if not data or not data.get("channels"):
        if getattr(link, "pre", ""):  # another tenant starts with no channels (the portal adds them)
            data = {"channels": []}
        else:
            data = json.loads(channels.FILE.read_text(encoding="utf-8"))
            link.write_json("channels.json", data)
    HOME.mkdir(parents=True, exist_ok=True)
    if getattr(link, "pre", ""):
        import ytaccess
        try:  # Merry Frames' Google Cloud client, while Merry Frames lets this studio upload with it
            ytaccess.sync(link, HOME)
        except Exception as e:
            log("could not check the studio's YouTube access:", e)
        # a studio: only the art Merry Frames gave its channels (tools/artlib.py), downloaded to this laptop; a
        # channel given a pack takes the pack's colours unless the studio chose its own
        import artlib
        try:
            dirs = artlib.fetch(link, HOME)
        except Exception as e:
            log("could not fetch the studio's art:", e)
            dirs = {k: str(HOME / "art" / k) for k in ((link.read_json(artlib.GIVEN, {}) or {}).get("channels") or {})}
        given = (link.read_json(artlib.GIVEN, {}) or {}).get("channels") or {}
        data = {**data, "channels": [{**c, "colors": c.get("colors") or (given.get(c.get("id"), {}).get("colors") or {})}
                                     for c in data.get("channels") or []]}
        os.environ["MF_ART_DIRS"] = json.dumps(dirs)
    else:
        os.environ.pop("MF_ART_DIRS", None)
        if not PROJECT:  # a Merry Frames laptop set up with the setup file: the channels' art from the project laptop
            import artlib
            try:
                artlib.fetch_own(link, HOME)
            except Exception as e:
                log("could not fetch Merry Frames' art:", e)
    path = HOME / "channels.json"
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    os.environ["MF_CHANNELS"] = str(path)
    return channels.load()


def yt_title(edit: dict, info: dict, kind: str, ch: str = "") -> str:
    """'தமிழ் தலைப்பு | English title · நாள் 10' within YouTube's 100 characters (the channel's own title, if it has
    one)."""
    import make_video
    t = make_video.title_for(edit, ch) if ch else (edit.get("title") or {})
    english = edit.get("lang") == "en"  # an English version: its title is in "ta" (shown big), no Tamil
    parts = [x for x in ((t.get("ta") or "").strip(), "" if english else (t.get("en") or info.get("name", "")).strip()) if x]
    title = " | ".join(parts) or info.get("name", "Merry Farms")
    if edit.get("day"):
        title += f" · Day {edit['day']}" if english else f" · நாள் {edit['day']}"
    if kind == "short" and len(title) + 8 <= 100:
        title += " #Shorts"
    return title[:100]


def yt_description(edit: dict, info: dict, ch: str) -> str:
    d = ((edit.get("description") or {}).get(ch) or "").strip()
    if not d:
        import make_video
        t = make_video.title_for(edit, ch)
        d = "\n".join(x for x in (t.get("ta"), t.get("en") or info.get("name"), info.get("context")) if x)
    foot = FOOTER.format(year=time.strftime("%Y"))
    return d if foot in d else f"{d}\n\n{foot}"


def downloadable(link: Link, ep: str, edit: dict, out: Path, files: list[str]) -> dict:
    """The finished videos ready to download in the app opened on this laptop (Download for YouTube): each one (and
    each channel's thumbnail) linked into the file server's folder (a hard link: no extra space; a copy if that
    fails), and the title, description and tags to paste into YouTube Studio. Big files never go online."""
    pre = getattr(link, "pre", "") or ""
    dest = BASE_HOME / "served" / f"{pre}episodes/{ep}/final"
    dest.mkdir(parents=True, exist_ok=True)
    for old in dest.iterdir():
        old.unlink()
    info = link.read_json(f"episodes/{ep}/episode.json", {}) or {}
    chans = {c["id"]: c for c in __import__("channels").load()}
    text, shared = {}, []
    for f in files + sorted(p.name for p in out.glob("*-thumbnail.png")):
        try:
            os.link(out / f, dest / f)
        except OSError:
            shutil.copyfile(out / f, dest / f)
        shared.append(f)
    for f in files:
        m = re.match(r"(.+)-(long|short)\.mp4$", f)
        if not m:
            continue
        ch, kind = m.group(1), m.group(2)
        chinfo = {**info, "name": (chans.get(ch) or {}).get("name") or info.get("name", "")}
        desc = yt_description(edit, chinfo, ch)
        if pre:  # a studio's own text, without Merry Frames' footer
            desc = desc.replace(FOOTER.format(year=time.strftime("%Y")), "").strip()
        text[f] = {"title": yt_title(edit, chinfo, kind, ch), "description": desc,
                   "tags": edit.get("tags") or (chans.get(ch) or {}).get("tags") or []}
    return {"download": {"path": f"{pre}episodes/{ep}/final", "files": shared, "youtube": text}}


def studio(link: Link) -> dict | None:
    """Another tenant's status and plan (studio.json, written by the portal); None for tenant #1 (no limits)."""
    return (link.read_json("studio.json", {}) or {}) if getattr(link, "pre", "") else None


def may_publish(link: Link) -> str:
    """Why this tenant may not publish yet, or "" when it may."""
    s = studio(link)
    if s is None or s.get("status") in ("trial", "active"):
        return ""
    return {"review": "this studio is still being reviewed by the portal; publishing starts once it is approved",
            "paused": "this studio is paused", "ended": "this studio has ended"}.get(s.get("status", ""), "this studio is not active")


REVIEW_JOBS = {"scan", "storage", "usage", "yt_library", "purge", "clip_purge"}  # what a studio under review may ask the laptop for
REVIEW_YOUTUBE = {"test", "connect", "exchange", "disconnect"}  # connecting the channel is part of the review


def waiting_for_review(link: Link, job: dict) -> str:
    """Why this job waits (a studio not yet approved by the portal: no videos made, edited or uploaded), or ""."""
    s = studio(link)
    if s is None or s.get("status") != "review":
        return ""
    if job.get("type") in REVIEW_JOBS:
        return ""
    if job.get("type") == "youtube" and (job.get("params") or {}).get("action", "test") in REVIEW_YOUTUBE:
        return ""
    return ("your studio is waiting for the portal's review: videos are made and uploaded once it is approved "
            "(clips you add and channels you connect are kept)")


def do_publish(link: Link, job: dict, cfg: dict, progress) -> str:
    why = may_publish(link)
    if why:
        raise RuntimeError(why)
    """Send a ready video to YouTube on every channel with a time in the Upload list: full-quality file, title,
    description (with the copyright line), tags, scheduled publish time (or now, if the time has passed), the chosen
    thumbnail, Tamil captions, the channel's playlist. Already-sent parts are skipped, so it can be run again."""
    import youtube
    from datetime import datetime, timezone
    ep = job["episode"]
    info = link.read_json(f"episodes/{ep}/episode.json") or {}
    edit = link.read_json(f"episodes/{ep}/edit.json") or {}
    final = link.read_json(f"episodes/{ep}/final.json")
    if info.get("status") not in ("ready", "uploaded"):
        raise RuntimeError("mark the video ready to upload first")
    if not final or final.get("laptop") != cfg["name"] or not Path(final["folder"]).exists():
        progress("making the full quality on this laptop first")
        do_build(link, {**job, "params": {"final": "1"}}, cfg, progress)
        final = link.read_json(f"episodes/{ep}/final.json")
    out = Path(final["folder"])
    schedule = info.get("schedule") or {}
    lang = "en" if edit.get("lang") == "en" else "ta"  # an English version is marked English on YouTube
    only = job.get("params", {}).get("channel")
    ready = youtube.connected()
    uploads = info.get("uploads") or {}
    settings = (link.read_json("settings.json", {}) or {}).get("youtube", {})
    done, skipped = [], []
    sync_channels(link)
    youtube.CHANNELS.clear()
    youtube.CHANNELS.update({c["id"]: c["name"] for c in __import__("channels").load()})
    for ch in youtube.CHANNELS:
        if only and ch != only:
            continue
        when = schedule.get(ch)
        if not when:
            continue
        if not approved_for(info, ch):
            skipped.append(f"{youtube.CHANNELS[ch]} not approved yet (Upload list → Approve)")
            continue
        if ch not in ready:
            skipped.append(f"{youtube.CHANNELS[ch]} not connected on {cfg['name']}")
            continue
        yt = youtube.YouTube(ch)
        at = datetime.fromisoformat(when.replace("Z", "+00:00"))
        if at.tzinfo is None:
            at = at.replace(tzinfo=timezone.utc)
        later = at.timestamp() > time.time() + 15 * 60
        for kind in ("long", "short"):
            video = out / f"{ch}-{kind}.mp4"
            if not video.exists() or (uploads.get(ch) or {}).get(kind, {}).get("id"):
                continue
            progress(f"{youtube.CHANNELS[ch]}: sending the {'Short' if kind == 'short' else 'video'}")
            snippet = {"title": yt_title(edit, info, kind, ch), "description": yt_description(edit, info, ch),
                       "tags": edit.get("tags") or [], "categoryId": settings.get("category", "15"),
                       "defaultLanguage": lang, "defaultAudioLanguage": lang}
            status = {"privacyStatus": "private" if later else "public", "selfDeclaredMadeForKids": False}
            synthetic = is_synthetic(final, edit, kind)
            if synthetic:  # YouTube's "altered or synthetic content": the voice-over is the trained voice
                status["containsSyntheticMedia"] = True
            if later:
                status["publishAt"] = at.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
            vid = yt.upload_video(video, snippet, status, progress)
            rec = {"id": vid, "url": f"https://youtu.be/{vid}", "at": now(), "publish_at": status.get("publishAt"),
                   "laptop": cfg["name"], "warnings": [], **({"synthetic": True} if synthetic else {})}
            thumb = out / f"{ch}-thumbnail.png"
            if kind == "long" and thumb.exists():
                try:
                    yt.set_thumbnail(vid, thumb)
                except Exception as e:  # custom thumbnails need a phone-verified channel
                    rec["warnings"].append(f"thumbnail: {e}")
            subs = ((out / f"{kind}.srt", "en", "English"),) if lang == "en" else \
                ((out / f"{kind}.srt", "ta", "தமிழ்"), (out / f"{kind}.en.srt", "en", "English"))
            for srt, s_lang, label in subs:
                if srt.exists() and srt.stat().st_size > 10:
                    try:
                        yt.add_captions(vid, srt, s_lang, label)
                    except Exception as e:
                        rec["warnings"].append(f"captions ({s_lang}): {e}")
            try:
                chinfo = next((c for c in sync_channels(link) if c["id"] == ch), {})
                yt.add_to_playlist(yt.playlist(chinfo.get("playlist") or f"{chinfo.get('name', ch)} videos"), vid)
            except Exception as e:
                rec["warnings"].append(f"playlist: {e}")
            uploads.setdefault(ch, {})[kind] = rec
            info["uploads"] = uploads
            link.write_json(f"episodes/{ep}/episode.json", info)  # saved after each upload, so a retry skips it
            done.append(f"{youtube.CHANNELS[ch]} {kind}: {rec['url']}" + (" (scheduled)" if later else ""))
    wanted = [(ch, k) for ch in schedule if schedule.get(ch) for k in ("long", "short") if (out / f"{ch}-{k}.mp4").exists()]
    if wanted and all((uploads.get(ch) or {}).get(k, {}).get("id") for ch, k in wanted):
        info["status"] = "uploaded"
        link.write_json(f"episodes/{ep}/episode.json", info)
    if skipped and not done:
        raise RuntimeError("; ".join(skipped))
    return "; ".join(done + skipped) or "nothing to send (no times set in the Upload list)"


def do_unpublish(link: Link, job: dict, cfg: dict, progress) -> str:
    """Pause: make the video private on YouTube (params channel optional); it stays there and can be shown again."""
    import youtube
    info = link.read_json(f"episodes/{job['episode']}/episode.json") or {}
    privacy = job.get("params", {}).get("privacy", "private")
    n = 0
    for ch, kinds in (info.get("uploads") or {}).items():
        if job.get("params", {}).get("channel") not in (None, ch):
            continue
        for rec in kinds.values():
            youtube.YouTube(ch).set_privacy(rec["id"], privacy)
            rec["privacy"] = privacy
            n += 1
    link.write_json(f"episodes/{job['episode']}/episode.json", info)
    return f"{n} video(s) now {privacy}"


def do_remove(link: Link, job: dict, cfg: dict, progress) -> str:
    """Delete the video from YouTube (all channels, or params channel); it goes back to the Upload list."""
    import youtube
    info = link.read_json(f"episodes/{job['episode']}/episode.json") or {}
    n = 0
    for ch in list((info.get("uploads") or {})):
        if job.get("params", {}).get("channel") not in (None, ch):
            continue
        for kind, rec in list(info["uploads"][ch].items()):
            youtube.YouTube(ch).delete(rec["id"])
            del info["uploads"][ch][kind]
            n += 1
    info["status"] = "ready"
    link.write_json(f"episodes/{job['episode']}/episode.json", info)
    return f"{n} video(s) deleted from YouTube"


def approved_for(info: dict, ch: str) -> bool:
    """Approved for this channel in the Upload list (videos made before per-channel approval: always)."""
    return "approved" not in info or ch in (info.get("approved") or {})


def still_to_send(info: dict) -> list[str]:
    """Channels with a time, approved, and not yet on YouTube."""
    ups = info.get("uploads") or {}
    return [ch for ch, at in (info.get("schedule") or {}).items()
            if at and approved_for(info, ch) and not (ups.get(ch) or {}).get("long", {}).get("id")
            and not (ups.get(ch) or {}).get("short", {}).get("id")]


def daily_library(link: Link) -> None:
    """Once a day, read each connected channel's videos again (a few units of YouTube's 10,000 a day), so Insights
    and the YouTube page stay current and the daily view history grows."""
    try:
        import youtube
        chans = list(youtube.connected())
    except Exception:
        return
    stale = []
    for ch in chans:
        lib = link.read_json(f"youtube/{ch}.json", {}) or {}
        when = lib.get("fetched", "")
        if not when or (time.time() - datetime_ts(when)) > 20 * 3600:
            stale.append(ch)
    if stale and not any(j["type"] == "yt_library" and j["state"] in ("queued", "running") for j in link.jobs()):
        link.new_job("_app", "yt_library")
        log("queued the daily read of the channels' videos")


def datetime_ts(iso: str) -> float:
    from datetime import datetime
    try:
        return datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp()
    except ValueError:
        return 0.0


def auto_publish(link: Link, cfg: dict) -> None:
    if may_publish(link):
        return
    """Every few minutes: a ready video with a time and its full quality is sent by itself (settings youtube.auto)."""
    if ((link.read_json("settings.json", {}) or {}).get("youtube") or {}).get("auto") is False:
        return
    try:
        import youtube
        if not youtube.connected():
            return
    except Exception:
        return
    jobs = link.jobs()
    for e in episodes(link):
        if e.get("status") not in ("ready", "uploaded") or not still_to_send(e):
            continue  # one channel can go out long after another
        if not link.read_json(f"episodes/{e['id']}/final.json"):
            continue
        if any(j["episode"] == e["id"] and j["type"] == "publish" and j["state"] in ("queued", "running", "failed") for j in jobs):
            continue
        link.new_job(e["id"], "publish")
        log(f"queued publishing of {e.get('name', e['id'])}")


def listen_for_captions(link: Link, ep: str, edit: dict, settings: dict, progress) -> dict:
    """Listen to the pieces not listened to yet and keep what was heard in the edit (in the link too, so the family
    can correct it). Returns the edit to build from."""
    import captions
    import make_video
    work = HOME / "voices-lines"
    work.mkdir(parents=True, exist_ok=True)

    def voice_of(seg: dict) -> Path | None:
        use = seg.get("voice_src")
        if seg.get("rec") and use in (None, "recorded"):
            path = HOME / "episodes" / ep / "rec" / Path(seg["rec"]).name
            if path.exists() or link.get_file(f"episodes/{ep}/{seg['rec']}", path):
                return path
            if use == "recorded":
                return None
        line = (seg.get("line") or "").strip()
        return make_video.voice_line(line, edit.get("voice") or {}, work)[0] if line else None

    if not captions.fill(edit, settings, make_video.source, make_video.has_audio, voice_of, progress):
        return edit
    latest = link.read_json(f"episodes/{ep}/edit.json") or edit  # someone may have saved while the laptop listened
    merged = captions.merge_into(latest, edit)
    link.write_json(f"episodes/{ep}/edit.json", merged)
    return merged


def do_captions(link: Link, job: dict, cfg: dict, progress) -> str:
    """captions [again=1]: write down what is said in each piece (and English) now, without building, so the family
    can check it in the editor. again=1 listens to every piece again (corrections are lost)."""
    ep = job["episode"]
    edit = link.read_json(f"episodes/{ep}/edit.json")
    if not edit:
        raise RuntimeError("this video has no pieces yet")
    if job.get("params", {}).get("again"):
        for kind in ("long", "short"):
            for seg in (edit.get(kind) or {}).get("segments", []):
                for k in ("said", "said_range", "line_en", "line_en_from"):
                    seg.pop(k, None)
        link.write_json(f"episodes/{ep}/edit.json", edit)
    edit = listen_for_captions(link, ep, edit, link.read_json("settings.json", {}) or {}, progress)
    n = sum(len(s.get("said") or []) for k in ("long", "short") for s in (edit.get(k) or {}).get("segments", []))
    return f"{n} spoken line(s) written down" if n else "no speech heard in the pieces"


class ClipsGone(RuntimeError):
    pass


def leave_out_missing(link: Link, edit: dict, cfg: dict, progress) -> tuple[dict, list[str]]:
    """Clips moved, renamed or deleted in Google Drive since the video was made: their pieces are left out of this
    build (the saved edit is not changed: the app offers to take them out for good), and the clip list is refreshed
    so the app shows them as gone. Only when nothing is left does the build stop, with a plain message."""
    def there(src: str) -> bool:
        try:
            return not src.startswith("drive:") or clips.resolve(src).exists()
        except Exception:
            return False
    missing = sorted({seg["src"] for k in ("long", "short") for seg in (edit.get(k) or {}).get("segments", [])
                      if not there(seg.get("src", ""))})
    if not missing:
        return edit, []
    progress(f"{len(missing)} clip(s) are no longer in Google Drive: building without them")
    try:
        do_scan(link, None, cfg)  # the app's clip list follows Drive at once
    except Exception as e:
        log("clip list refresh failed:", e)
    edit = dict(edit)
    for k in ("long", "short"):
        if edit.get(k):
            edit[k] = {**edit[k], "segments": [s for s in edit[k].get("segments", []) if s.get("src") not in missing]}
            if not edit[k]["segments"]:
                edit.pop(k)
    if not (edit.get("long") or edit.get("short")):
        names = ", ".join(m.split("/", 1)[-1] for m in missing[:3]) + (" …" if len(missing) > 3 else "")
        raise ClipsGone(f"None of this video's clips are in Google Drive any more ({names}): they were moved, renamed "
                        "or deleted there. Add other clips to this video in the editor, or delete the video.")
    return edit, missing


VOICE_FILES = ("webm", "m4a", "wav", "mp3", "ogg", "mp4")


def round_minutes(minutes: float) -> float:
    """Measured on this kind of laptop (i5, no graphics card): about 3 minutes of training per minute of voice."""
    return max(1.0, 3.0 * minutes)


def voice_list(link: Link) -> list[dict]:
    """The studio's voices (myvoice/voices.json, written by the app). A studio from before several voices has only
    the first one ("main", its files where the single voice always was)."""
    vs = link.read_json("myvoice/voices.json")
    if isinstance(vs, list):
        return [v for v in vs if isinstance(v, dict) and v.get("id")]
    old = link.read_json("myvoice/consent.json", {}) or {}
    return [{"id": "main", "name": "My voice", "consent": old}] if old.get("own") else []


def voice_entry(link: Link, who: str) -> dict:
    v = next((x for x in voice_list(link) if x["id"] == who), None)
    if not v:
        raise RuntimeError("that voice was deleted in the app")
    return v


def pick_voice(link: Link, ep: str | None = None) -> str | None:
    """The voice to use: the video's choice (edit.voice.who), else the first trained voice on this laptop."""
    import myvoice
    if ep:
        who = ((link.read_json(f"episodes/{ep}/edit.json", {}) or {}).get("voice") or {}).get("who")
        if who:
            return who
    return next((v["id"] for v in voice_list(link) if myvoice.model(HOME, v["id"])), None)


def do_voice_train(link: Link, job: dict, cfg: dict, progress) -> str:
    """voice_train who=<voice> [rounds=20] [fresh=1]: train (or train more) a voice on its recordings
    (tools/myvoice.py). Starts the training as its own low-priority program and returns at once; when another voice
    is training on this laptop, this one waits its turn (sync_voice starts it)."""
    import myvoice
    if not myvoice.installed():
        raise RuntimeError(f"My voice is not installed on {cfg['name']} yet: My voice → Install on {cfg['name']} "
                           "(about 3.5 GB, 30-60 minutes)")
    p = job.get("params", {})
    who = myvoice.check(p.get("who") or "main")
    entry = voice_entry(link, who)
    if (entry.get("consent") or {}).get("own") is not True:
        raise RuntimeError(f"first tick that {entry.get('name', 'this voice')} is the person's own voice (My voice)")
    st = myvoice.status(HOME, who)
    if st.get("state") in myvoice.BUSY and myvoice.alive(st.get("pid")):
        return f"already training (round {st.get('round', 0)} of {st.get('rounds')})"
    prefix = myvoice.link_prefix(who)
    listed = link.read_json(f"{prefix}samples.json")  # the app's list (takes removed there are left out)
    names = sorted(f"{prefix}samples/{x['name']}" for x in listed if x.get("name")) if isinstance(listed, list) else \
        sorted(n for n in link.list(f"{prefix}samples/") if n.rsplit(".", 1)[-1].lower() in VOICE_FILES)
    sig = hashlib.sha1("|".join(names).encode()).hexdigest()[:12]
    add = max(1, min(400, int(p.get("rounds") or 20)))
    fresh = p.get("fresh") == "1" or sig != st.get("samples") or not myvoice.model(HOME, who)
    f = myvoice.folder(HOME, who)
    if fresh:
        recs_dir = f / "recordings"
        recs_dir.mkdir(parents=True, exist_ok=True)
        keep = set()
        for i, n in enumerate(names):
            local = recs_dir / Path(n).name
            keep.add(local.name)
            progress(f"fetching recording {i + 1} of {len(names)}")
            if not local.exists():
                link.get_file(n, local)
        for old in recs_dir.iterdir():
            if old.name not in keep:
                old.unlink()
        progress("listening to the recordings")
        recs = sorted(recs_dir.iterdir())
        quiet = myvoice.silent(recs)
        if quiet:  # a muted or blocked microphone records silence: say so, and which takes, instead of "too few minutes"
            log(f"my voice {who}: {len(quiet)} of {len(recs)} recordings are silent")
        progress("cleaning the recordings")
        minutes = myvoice.prepare([r for r in recs if r not in quiet], HOME, who)
        if minutes < myvoice.MIN_MINUTES:
            why = (f"{len(quiet)} of {len(recs)} recordings are silent: no sound reached the app from the microphone. "
                   "Remove them, check the microphone (the sound meter moves while you speak) and record again. "
                   if quiet else "")
            msg = why + f"Only {minutes:.1f} minutes of voice: record at least {myvoice.MIN_MINUTES} (about 10 is best)."
            myvoice.set_status(HOME, who, {**st, "state": "failed", "message": msg, "updated": now(), "laptop": cfg["name"],
                                           "silent": [r.name for r in quiet]})
            link.write_json(f"{prefix}status.json", {"state": "failed", "message": msg, "updated": now(), "laptop": cfg["name"],
                                                     "silent": [r.name for r in quiet]})
            raise RuntimeError(msg)
        total = add
        st = {"samples": sig, "minutes": round(minutes, 1), "rounds": total, "round": 0, "started": now(), "fresh": True}
    else:
        minutes = float(st.get("minutes") or 0)
        total = int((myvoice.model(HOME, who) or {}).get("rounds") or st.get("round") or 0) + add
        st = {**st, "rounds": total, "fresh": False, "message": ""}
    busy = myvoice.training_now(HOME)
    if busy and busy != who:
        other = next((v.get("name") for v in voice_list(link) if v["id"] == busy), "another voice")
        myvoice.set_status(HOME, who, {**st, "state": "waiting", "pid": None, "updated": now(), "laptop": cfg["name"],
                                       "message": f"waits for {other} to finish training"})
        sync_voice(link, cfg)
        return f"waits its turn: {other} is training on {cfg['name']}"
    myvoice.set_status(HOME, who, {**st, "state": "starting", "updated": now(), "laptop": cfg["name"]})
    pid = myvoice.start(HOME, who, total, fresh)
    myvoice.set_status(HOME, who, {**myvoice.status(HOME, who), "pid": pid})
    sync_voice(link, cfg)
    hours = (add * round_minutes(minutes) + (minutes * 1.0 if fresh else 0)) / 60
    return (f"training {entry.get('name', who)} on {cfg['name']}: {add} round(s) on {minutes:.1f} minutes of voice, "
            f"about {hours:.0f} hour(s); the laptop keeps making videos meanwhile")


def do_voice_stop(link: Link, job: dict, cfg: dict, progress) -> str:
    import myvoice
    myvoice.stop(HOME, myvoice.check(job.get("params", {}).get("who") or "main"))
    sync_voice(link, cfg)
    return "training stopped; Train more continues where it stopped"


def do_voice_delete(link: Link, job: dict, cfg: dict, progress) -> str:
    """voice_delete who=<voice>: the voice is gone for good: its training stopped, its recordings and status deleted
    from the link, and its model and working files from this laptop. Videos that chose it build with their usual
    voice."""
    import myvoice
    who = myvoice.check(job.get("params", {}).get("who") or "")
    myvoice.remove(HOME, who)
    prefix = myvoice.link_prefix(who)
    n = 0
    for name in link.list(prefix):
        if who == "main" and (name.startswith("myvoice/v/") or name == "myvoice/voices.json"):
            continue  # the other voices and the list itself
        link.delete(name)
        n += 1
    sync_voice(link, cfg)
    return f"voice deleted ({n} file(s) in the studio, and its model on {cfg['name']})"


def do_voice_try(link: Link, job: dict, cfg: dict, progress) -> str:
    """voice_try who=<voice> text=<line> [voice=pallavi] | rec=<…/try-in/…>: the line (app voice) or the recording,
    in the trained voice; the result goes to <voice prefix>try/<job>.m4a and into the job ("file")."""
    import myvoice
    p = job.get("params", {})
    who = myvoice.check(p.get("who") or "main")
    if not myvoice.model(HOME, who):
        raise RuntimeError("this voice is not trained on this laptop yet: train it first")
    work = myvoice.folder(HOME, who) / "try"
    work.mkdir(parents=True, exist_ok=True)
    if p.get("rec"):
        src = work / Path(p["rec"]).name
        if not (src.exists() or link.get_file(p["rec"], src)):
            raise RuntimeError("the recording was not found")
    else:
        text = (p.get("text") or "").strip()
        if not text:
            raise RuntimeError("write a line to hear")
        import make_video
        progress("making the line with the app voice")
        src, _ = make_video.voice_line(text, {"name": p.get("voice") or "pallavi"}, work)
    progress("turning it into the trained voice (the model loads first: about half a minute)")
    done = myvoice.convert_many(HOME, who, [(src, work / f"{job['id']}.wav")], progress)
    if not done:
        raise RuntimeError("it could not be turned into the trained voice")
    out = work / f"{job['id']}.m4a"
    subprocess.run([str(myvoice.FFMPEG), "-y", "-loglevel", "error", "-i", done[str(src)], "-c:a", "aac", "-b:a", "128k",
                    str(out)], check=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    name = f"{myvoice.link_prefix(who)}try/{job['id']}.m4a"
    link.put_file(out, name)
    link.update_job(job, file=name)
    return "ready: listen in the app"


def sync_voice(link: Link, cfg: dict) -> None:
    """Each voice's training progress to the app (<voice prefix>status.json). A training stopped by the laptop
    being turned off or restarted is continued (a few times at most); a waiting voice starts when none is training."""
    import myvoice
    if not (HOME / "myvoice").exists():
        return
    for who in myvoice.local_voices(HOME):
        st = myvoice.status(HOME, who)
        if st.get("state") in myvoice.BUSY and not myvoice.alive(st.get("pid")):
            if myvoice.installed() and int(st.get("resumes") or 0) < 6 and not myvoice.training_now(HOME):
                pid = myvoice.start(HOME, who, int(st.get("rounds") or 20), st.get("state") != "training")
                st = {**st, "pid": pid, "resumes": int(st.get("resumes") or 0) + 1, "updated": now(),
                      "message": "continuing where it stopped"}
                log(f"my voice {who}: training continued (round {st.get('round', 0)} of {st.get('rounds')})")
            elif int(st.get("resumes") or 0) >= 6:
                st = {**st, "state": "failed", "pid": None, "message": "the training stopped several times: Train more to try again"}
            myvoice.set_status(HOME, who, st)
    if not myvoice.training_now(HOME):  # the next waiting voice, oldest first
        waiting = sorted((v for v in myvoice.local_voices(HOME) if myvoice.status(HOME, v).get("state") == "waiting"),
                         key=lambda v: myvoice.status(HOME, v).get("updated", ""))
        if waiting:
            who = waiting[0]
            st = myvoice.status(HOME, who)
            myvoice.set_status(HOME, who, {**st, "state": "starting", "updated": now(), "message": ""})
            pid = myvoice.start(HOME, who, int(st.get("rounds") or 20), bool(st.get("fresh", True)))
            myvoice.set_status(HOME, who, {**myvoice.status(HOME, who), "pid": pid})
            log(f"my voice {who}: its turn to train")
    for who in myvoice.local_voices(HOME):
        st = myvoice.status(HOME, who)
        m = myvoice.model(HOME, who)
        out = {k: st.get(k) for k in ("state", "round", "rounds", "minutes", "message", "started", "updated", "silent")}
        out["laptop"] = st.get("laptop") or cfg["name"]
        if st.get("state") in ("training", "starting", "preparing", "waiting") and st.get("minutes"):
            left = max(0, int(st.get("rounds") or 0) - int(st.get("round") or 0))
            out["hours_left"] = round(left * round_minutes(float(st["minutes"])) / 60, 1)
        if m:
            out["model"] = {"trained": m.get("trained"), "rounds": m.get("rounds"), "minutes": m.get("minutes")}
        name = f"{myvoice.link_prefix(who)}status.json"
        if out != (link.read_json(name, {}) or {}):
            link.write_json(name, out)


def synthetic_kinds(edit: dict) -> list[str]:
    """The videos (long / short) whose voice-over was made with the trained voice: YouTube asks for those to be
    marked as altered or synthetic content (a real person's voice made by a computer)."""
    return [k for k in ("long", "short") if any(s.get("mine_path") for s in (edit.get(k) or {}).get("segments", []))]


def is_synthetic(final: dict, edit: dict, kind: str) -> bool:
    """Marked at upload: from the full-quality build; for one built before this was recorded, from the edit's
    "Sound like me" choice (to be safe)."""
    if "synthetic" in final:
        return kind in (final.get("synthetic") or [])
    return (edit.get("voice") or {}).get("mine") in ("app", "all")


def apply_my_voice(edit: dict, ep: str, progress, link: Link | None = None) -> None:
    """edit.voice.mine = "app" (the app voice lines) or "all" (also recordings by others): those voices are turned
    into the chosen trained voice (edit.voice.who; default the first trained one) before the build
    (tools/myvoice.py); make_video uses seg["mine_path"]."""
    import make_video
    import myvoice
    v = edit.get("voice") or {}
    mine = v.get("mine")
    if mine not in ("app", "all"):
        return
    who = v.get("who")
    if not who or not myvoice.model(HOME, who):  # none chosen, or the chosen one was deleted: the first trained one
        who = (pick_voice(link) if link else None) or "main"
    if not myvoice.model(HOME, who):
        progress("that voice is not trained on this laptop (it may have been deleted): the voice-over stays as it is")
        return
    work = HOME / "episodes" / ep / "mine-src"
    work.mkdir(parents=True, exist_ok=True)
    pairs, where = [], []
    for kind in ("long", "short"):
        for seg in (edit.get(kind) or {}).get("segments", []):
            use = make_video.voice_source(seg)
            if use == "app":
                src, _ = make_video.voice_line((seg.get("line") or "").strip(), edit.get("voice") or {}, work)
            elif use == "recorded" and mine == "all":
                src = Path(seg["rec_path"])
            else:
                continue
            pairs.append((src, myvoice.cached(HOME, who, src)))
            where.append((seg, src))
    if not pairs:
        return
    progress(f"turning {len(pairs)} line(s) into the trained voice")
    done = myvoice.convert_many(HOME, who, pairs, progress)
    for seg, src in where:
        if str(src) in done:
            seg["mine_path"] = done[str(src)]
    if len(done) < len(where):
        progress(f"{len(where) - len(done)} line(s) kept their voice (could not be turned into the trained voice)")


def do_build(link: Link, job: dict, cfg: dict, progress) -> str:
    ep = job["episode"]
    local = HOME / "episodes" / ep
    edit = link.read_json(f"episodes/{ep}/edit.json")  # JSON is data in every link, not a file
    fresh = job.get("params", {}).get("fresh")
    if not edit or fresh:
        progress("trimming the clips automatically (no AI)")
        new = plain_edit(link, job, progress)
        if edit and fresh:  # keep what people wrote; only the pieces are new
            for k in ("title", "voice", "description", "tags", "crisp", "thumbnail", "music", "day", "hook", "strap", "mix"):
                if k in edit:
                    new[k] = edit[k]
        edit = new
        link.write_json(f"episodes/{ep}/edit.json", edit)
    edit, missing = leave_out_missing(link, edit, cfg, progress)
    gone = (f"; left out {len(missing)} clip(s) no longer in Google Drive: "
            + ", ".join(m.split("/", 1)[-1] for m in missing[:3]) + (" …" if len(missing) > 3 else "")) if missing else ""
    import captions
    final = bool(job.get("params", {}).get("final"))
    listen_after = False
    settings = link.read_json("settings.json", {}) or {}
    if captions.pending(edit, settings):
        if final:  # captions: what is said in each piece, and English, written down once (tools/captions.py)
            try:
                edit = listen_for_captions(link, ep, edit, settings, progress)
            except Exception as e:  # captions never stop a build
                log("captions failed:", e)
                progress(f"captions skipped this time: {e}")
        else:  # a draft does not wait for the slow listening: it happens right after, for the next build
            listen_after = True
    if edit.get("crisp", True):  # mark which pieces need steadying or lifting, from each clip's analysis
        progress("checking which pieces need cleaning up")
        found: dict[str, dict | None] = {}
        for kind in ("long", "short"):
            for seg in (edit.get(kind) or {}).get("segments", []):
                if clips.is_photo(seg["src"]):
                    continue
                if seg["src"] not in found:
                    day, stem = analysis_name(seg["src"])
                    found[seg["src"]] = link.read_json(f"analysis/{day}/{stem}.json")
                seg["fix"] = autotrim.fixes(found[seg["src"]], float(seg.get("in", 0)), float(seg.get("out", 0)))
    for kind in ("long", "short"):  # voices recorded in the app, fetched once per laptop
        for seg in (edit.get(kind) or {}).get("segments", []):
            if seg.get("rec"):
                path = HOME / "episodes" / ep / "rec" / Path(seg["rec"]).name
                if path.exists() or link.get_file(f"episodes/{ep}/{seg['rec']}", path):
                    seg["rec_path"] = str(path)
                else:
                    progress(f"the recorded voice {seg['rec']} was not found; using the written line")
    try:
        apply_my_voice(edit, ep, progress, link)
    except Exception as e:  # never stops a build: the voices stay as they are
        log("my voice skipped:", e)
        progress("your voice could not be used this time; the voice-over stays as it is")
    synthetic = synthetic_kinds(edit)
    music = edit.get("music") or {}
    if music.get("track"):  # the chosen music, fetched from the shared library once per laptop
        path = MUSIC / music["track"]
        if path.exists() or link.get_file(f"music/{music['track']}", path):
            music["path"] = str(path)
        else:
            progress(f"the music {music['track']} is not in the library any more; building without it")
    for kind in ("long", "short"):  # music chosen for single pieces, fetched once per laptop
        for seg in (edit.get(kind) or {}).get("segments", []):
            if seg.get("music"):
                path = MUSIC / seg["music"]
                if path.exists() or link.get_file(f"music/{seg['music']}", path):
                    seg["music_path"] = str(path)
                else:
                    progress(f"the music {seg['music']} is not in the library any more; that piece has none")
    sync_channels(link)
    info_ch = (link.read_json(f"episodes/{ep}/episode.json") or {}).get("channels")
    if info_ch:
        edit["channels"] = info_ch  # build only for the channels this video is for
    mark = (settings.get("copyright") or {}).get("mark")
    edit.setdefault("copyright", mark if mark is not None else f"© {time.strftime('%Y')} Merry Frames")
    edit["captions"] = captions.options(settings)  # for make_video: which subtitles, burned in where
    local.mkdir(parents=True, exist_ok=True)
    (local / "edit.json").write_text(json.dumps(edit, ensure_ascii=False, indent=1), encoding="utf-8")
    # a quick 720p draft for checking in the app; the full quality (1440p, steadying …) only for final=1
    cmd = [PY, str(ROOT / "tools" / "make_video.py"), str(local / "edit.json"), *([] if final else ["--draft"])]
    if job.get("params", {}).get("only"):
        cmd += ["--only", job["params"]["only"]]
    progress("making the full-quality videos" if final else "building a draft to check", 5)
    proc = subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                            encoding="utf-8", errors="replace")
    out_lines = []
    for line in proc.stdout:
        out_lines.append(line.rstrip())
        m = re.match(r"step (\d+)/(\d+) (.*)", line.strip())
        if m:  # make_video's steps: 5 % before it, 95 % once all are done, the rest is sending the draft
            done, total = int(m.group(1)), max(1, int(m.group(2)))
            progress(m.group(3), 5 + round(90 * done / total))
        elif line.startswith("wrote"):
            log(" ", line.strip())
    if proc.wait() != 0:
        raise RuntimeError("make_video failed:\n" + "\n".join(out_lines[-15:]))
    out = local / "out"
    old = link.read_json(f"episodes/{ep}/build.json", {}) or {}
    if final:
        files = sorted(p.name for p in out.iterdir() if p.suffix == ".mp4" and "-preview" not in p.name)
        link.write_json(f"episodes/{ep}/final.json", {
            "built": now(), "laptop": cfg["name"], "folder": str(out), "files": files, "from_version": old.get("version"),
            "sizes": {f: (out / f).stat().st_size for f in files}, "synthetic": synthetic,
            **downloadable(link, ep, edit, out, files)})
        return f"full quality ready on {cfg['name']} ({len(files)} videos){gone}"
    progress("sending the draft to the app", 96)
    shared = sorted(p for p in out.iterdir()
                    if p.name.endswith("-preview.mp4") or p.suffix in (".srt", ".png") or p.name.startswith("thumb-frame-"))
    for p in shared:
        link.put_file(p, f"episodes/{ep}/out/{p.name}")
    chapters = out / "chapters.json"  # JSON goes in as data (every link), not as a file
    link.write_json(f"episodes/{ep}/chapters.json",
                    json.loads(chapters.read_text(encoding="utf-8")) if chapters.exists() else [])
    build = {"version": old.get("version", 0) + 1, "built": now(), "laptop": cfg["name"], "job": job["id"],
             "files": [p.name for p in shared], "draft": True, **({"missing": missing} if missing else {}),
             **({"synthetic": synthetic} if synthetic else {})}
    link.write_json(f"episodes/{ep}/build.json", build)
    link.delete(f"episodes/{ep}/final.json")  # an older full-quality version no longer matches this edit
    try:
        n = write_review(link, ep, edit, sorted(out.glob("*-preview.mp4")), progress)
    except Exception as e:  # the review never stops a build
        log("review failed:", e)
        n = 0
    if listen_after:
        newer = [j for j in link.jobs() if j.get("episode") == ep and j.get("type") == "captions" and j.get("state") in ("queued", "running")]
        if not newer:
            link.new_job(ep, "captions")
    return f"draft {build['version']} ready ({len(shared)} files)" + gone + (f"; {n} thing(s) to check" if n else "") +         ("; writing down what is said next" if listen_after else "")


def write_review(link: Link, ep: str, edit: dict, videos: list[Path], progress, flags_extra: list[dict] | None = None,
                 claude: bool = False) -> int:
    """review.json: what a person should look at before uploading (tools/review.py). Flags someone already marked as
    checked stay checked while their text is the same."""
    import review
    progress("checking the content (sensitive words, flashing)")
    extra_words = ((link.read_json("settings.json", {}) or {}).get("review") or {}).get("words") or []
    flags = review.review(videos[0] if videos else None, edit, extra_words=extra_words) + (flags_extra or [])
    old = link.read_json(f"episodes/{ep}/review.json", {}) or {}
    cleared = {f"{f.get('check')}|{f.get('where')}|{f.get('what')}": f.get("checked") for f in old.get("flags", []) if f.get("checked")}
    for f in flags:
        f["checked"] = cleared.get(f"{f['check']}|{f['where']}|{f['what']}")
    if not claude and old.get("claude"):  # keep Claude's last findings until it looks again
        flags += [f for f in old.get("flags", []) if f.get("check") == "claude"]
    link.write_json(f"episodes/{ep}/review.json", {"reviewed": now(), "flags": flags,
                                                   "claude": claude or bool(old.get("claude"))})
    return sum(1 for f in flags if f["level"] == "look" and not f.get("checked"))


def do_review(link: Link, job: dict, cfg: dict, progress) -> str:
    """review [claude=1]: check the latest draft again; with claude=1 Claude also looks (automatic mode only)."""
    ep = job["episode"]
    edit = link.read_json(f"episodes/{ep}/edit.json") or {}
    videos = sorted((HOME / "episodes" / ep / "out").glob("*-preview.mp4"))
    if not videos:
        for name in link.list(f"episodes/{ep}/out/"):
            if name.endswith("-preview.mp4"):
                local = HOME / "episodes" / ep / "out" / Path(name).name
                if link.get_file(name, local):
                    videos = [local]
                    break
    extra, use_claude = [], job.get("params", {}).get("claude") == "1"
    if use_claude:
        import review
        import suggest
        if not shutil.which("claude"):
            raise RuntimeError("Claude Code is not on this laptop")
        if not videos:
            raise RuntimeError("no draft to look at yet")
        progress("Claude is looking at the video")
        model = ((link.read_json("settings.json", {}) or {}).get("claude") or {}).get("model", "sonnet")
        try:
            extra, usage = review.claude_flags(videos[0], edit, HOME / "claude" / ep / f"review-{job['id']}", model=model)
        except suggest.Resting as e:
            raise Outcome("resting", str(e)) from None
        suggest.record_usage(link, ep, {**usage, "what": "content review", "at": now()})
    n = write_review(link, ep, edit, videos, progress, extra, use_claude)
    return f"{n} thing(s) to check" if n else "nothing to check"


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
        if clips.is_photo(src):
            continue  # photos have no movement or sound to look at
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
    """The first edit without AI (tools/autotrim.py): portrait clips make the Short, landscape clips the long video;
    each clip trimmed to its moving and speaking parts, dark, shaky and still stretches dropped, fitted to the target
    length (episode.json "target": {"short": s, "long": s}; defaults about 40 s and 4 minutes). No voice-over, so
    the clips keep their own sound."""
    analyses, _, _ = load_analyses(link, job, progress)
    info = link.read_json(f"episodes/{job['episode']}/episode.json", {}) or {}
    targets = {**autotrim.TARGETS, **(info.get("target") or {})}
    long, short = [], []
    for kind, group in (("short", short), ("long", long)):
        clips_of_kind = [a for a in analyses if (a.get("orientation") == "portrait") == (kind == "short")]
        for a, x, y in autotrim.plan(clips_of_kind, targets[kind]):
            group.append({"src": a["src"], "in": x, "out": y, "line": ""})
    # photos: a 4-second piece each, in the video that matches their shape (or the only one there is), and every
    # piece in the order the clips and photos were chosen
    srcs, _ = episode_clips(link, job["episode"])
    photos = [s for s in srcs if clips.is_photo(s)]
    if photos:
        library = {c["src"]: c for d in (link.read_json("clips.json", {}) or {}).get("days", {}).values() for c in d}
        for src in photos:
            portrait = library.get(src, {}).get("orientation") == "portrait"
            group = (short if portrait else long) if (long and short) else (long or short or (short if portrait else long))
            group.append({"src": src, "in": 0, "out": clips.PHOTO_SECONDS, "line": ""})
        order = {s: i for i, s in enumerate(srcs)}
        long.sort(key=lambda g: order.get(g["src"], 0))
        short.sort(key=lambda g: order.get(g["src"], 0))
    defaults = (link.read_json("settings.json", {}) or {}).get("defaults", {})
    edit = {"title": {"ta": "", "en": info.get("name", "")}, "crisp": defaults.get("crisp", True),
            "voice": {"name": defaults.get("voice", "pallavi"), "rate": defaults.get("rate", "+0%")}}
    # the shooting plan's day, only when chosen for this video (New video → Voice-over: "From the shooting plan",
    # episode.json lines = "plan", plan_day = n): its day number, Tamil title and voice-over lines, one line per
    # piece in order. Never by default: clips are not always filmed for the plan.
    plan = link.read_json("plan.json") or {}
    pday = next((d for d in plan.get("days", []) if d.get("day") == info.get("plan_day")), None) \
        if info.get("lines") == "plan" else None
    edit["lines_from"] = {"by": "none"}
    if pday:
        edit["day"] = pday["day"]
        edit["title"]["ta"] = pday.get("title_ta", "")
        lines = [l for l in pday.get("lines", []) if l.strip()]
        used = 0
        for target in (long, short):  # each kind tells the day's story from its start, as much as its pieces hold
            used = max(used, fill_lines(target, lines))
        if used:
            edit["lines_from"] = {"by": "plan", "day": pday["day"], "lines": used, "of": len(lines)}
    if long:
        edit["long"] = {"segments": long}
    if short:
        edit["short"] = {"segments": short}
    return edit


VOICE_CHARS_PER_S = 12.0  # the Tamil voices read about 12.5 letters a second (measured), a little slack
LINE_PAUSE = 0.4


def line_seconds(line: str) -> float:
    return len(line.strip()) / VOICE_CHARS_PER_S + LINE_PAUSE


def fill_lines(pieces: list[dict], lines: list[str]) -> int:
    """The plan's lines, in order, shared over the pieces: each piece takes as many as fit its length (the voice may
    run a little over, never by much); a piece too short for any line stays silent. Returns how many lines were used."""
    k = 0
    for seg in pieces:
        room = float(seg.get("out", 0)) - float(seg.get("in", 0)) - 1.0
        took, spent = [], 0.0
        while k < len(lines):
            need = line_seconds(lines[k])
            if spent + need <= room or (not took and need <= room * 1.15 and room >= 2.5):
                took.append(lines[k].strip())
                spent += need
                k += 1
            else:
                break
        seg["line"] = " ".join(took)
    return k


def load_analyses(link: Link, job: dict, progress) -> tuple[list[dict], Path, str]:
    srcs, context = episode_clips(link, job["episode"])
    do_analyse(link, {**job, "params": {}}, {}, progress)
    analyses, pics = [], HOME / "pictures" / job["episode"]
    for src in srcs:
        if clips.is_photo(src):
            continue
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
    s = suggest.parse_answer(answer, {a["src"] for a in analyses}, {a["src"]: a["seconds"] for a in analyses},
                             music_library(link))
    s.update(made=now(), mode=mode, request=request)
    ep = job["episode"]
    link.write_json(f"episodes/{ep}/suggestion.json", s)
    parts = [k for k in ("long", "short") if k in s]
    if apply_suggestion(link, ep, s):
        link.new_job(ep, "build")
        return f"Claude's edit is in use ({', '.join(parts)}); building it now"
    return f"suggestion ready ({', '.join(parts)}); check it in the app"


def music_library(link: Link) -> list[str]:
    """The shared music library's track names (link music/<file>): free tracks only."""
    return sorted({n.split("/", 1)[1] for n in link.list("music/") if "/" in n})


def apply_suggestion(link: Link, ep: str, s: dict) -> bool:
    """For a video made with "Claude writes it" (episode.json lines = "claude"): Claude's first answer is used at once
    (pieces, lines with their English, titles, descriptions, tags, its review), unless someone already wrote lines or
    used a suggestion. A later "Ask Claude again" is only offered, never applied by itself."""
    info = link.read_json(f"episodes/{ep}/episode.json", {}) or {}
    if info.get("lines") != "claude":
        return False
    edit = link.read_json(f"episodes/{ep}/edit.json", {}) or {}
    written = any((seg.get("line") or "").strip() for k in ("long", "short") for seg in (edit.get(k) or {}).get("segments", []))
    if edit.get("request") or written:
        return False
    for kind in ("long", "short"):
        if s.get(kind):
            edit[kind] = {"segments": [{k: v for k, v in seg.items() if k in ("src", "in", "out", "line", "line_en")}
                                       | ({"line_en_from": seg["line"].strip()} if seg.get("line_en") else {})
                                       for seg in s[kind]["segments"]]}
    title = s.get("title") or {}
    if title.get("ta") or title.get("en"):
        edit["title"] = {**(edit.get("title") or {}), **{k: v for k, v in title.items() if v}}
    for k in ("description", "tags"):
        if s.get(k):
            edit[k] = s[k]
    if s.get("review"):
        edit["claude_review"] = s["review"]
    music = s.get("music") or {}
    if music.get("track") and not (edit.get("music") or {}).get("track"):  # Claude's pick from the free library
        edit["music"] = {"track": music["track"], "volume": 0.14}
    if music.get("mood") or music.get("search"):
        edit["music_idea"] = {k: music[k] for k in ("mood", "search") if music.get(k)}
    edit["request"] = s["request"]
    edit["lines_from"] = {"by": "claude", "mode": s.get("mode")}
    link.write_json(f"episodes/{ep}/edit.json", edit)
    named = (title.get("en") or title.get("ta") or "").strip()
    if info.get("auto_name") and named:  # left unnamed in New video: Claude's title names it
        info.update(name=named[:80], auto_name=False)
        link.write_json(f"episodes/{ep}/episode.json", info)
    return True


def do_suggest(link: Link, job: dict, cfg: dict, progress) -> str:
    ep = job["episode"]
    settings = (link.read_json("settings.json", {}) or {}).get("claude", {})
    mode = job.get("params", {}).get("mode") or ("automatic" if settings.get("automatic") else "manual")
    st = studio(link)
    if st is not None and mode == "automatic" and not (st.get("plan") or {}).get("claude"):
        mode = "manual"  # this studio's plan does not include the portal's Claude: the free manual way
        progress("this studio's plan does not include Claude on the laptop: preparing the manual way")
    analyses, pics, context = load_analyses(link, job, progress)
    request = job.get("params", {}).get("request") or job["id"]
    req_dir = HOME / "claude" / ep / request
    info = link.read_json(f"episodes/{ep}/episode.json", {}) or {}
    prompt = suggest.build_request(analyses, pics, req_dir, context, music_library(link), info.get("name", ""),
                                   info.get("target"))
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


CHAT = "chat.json"  # episodes/<id>/chat.json: {"messages": [{"role": "you"|"claude", "text", "at", "by"?}]}


def chat_add(link: Link, ep: str, msg: dict) -> None:
    c = link.read_json(f"episodes/{ep}/{CHAT}", {}) or {}
    c.setdefault("messages", []).append({"at": now(), **msg})
    link.write_json(f"episodes/{ep}/{CHAT}", c)


def do_revise(link: Link, job: dict, cfg: dict, progress) -> str:
    """The chat with Claude about a video (Watch → Talk to Claude): the family's message (already in chat.json, the
    last "you" message) with the video as it is, the facts and the pictures; Claude's changes are used at once and
    the video is built again; its reply goes into the chat. Automatic (Claude Code on this laptop) or by hand."""
    ep = job["episode"]
    settings = (link.read_json("settings.json", {}) or {}).get("claude", {})
    mode = job.get("params", {}).get("mode") or ("automatic" if settings.get("automatic") else "manual")
    st = studio(link)
    if st is not None and mode == "automatic" and not (st.get("plan") or {}).get("claude"):
        mode = "manual"
    if mode == "automatic" and not shutil.which("claude"):
        mode = "manual"
    msgs = (link.read_json(f"episodes/{ep}/{CHAT}", {}) or {}).get("messages", [])
    mine = [m for m in msgs if m.get("role") == "you"]
    if not mine:
        raise RuntimeError("no message to Claude")
    message, history = mine[-1]["text"], msgs[:msgs.index(mine[-1])]
    progress("Claude is reading your message")
    analyses, pics, context = load_analyses(link, job, progress)
    edit = link.read_json(f"episodes/{ep}/edit.json", {}) or {}
    info = link.read_json(f"episodes/{ep}/episode.json", {}) or {}
    request = job.get("params", {}).get("request") or job["id"]
    req_dir = HOME / "claude" / ep / request
    prompt = suggest.build_request(analyses, pics, req_dir, context, music_library(link), info.get("name", ""),
                                   info.get("target"), task=suggest.revise_task(edit, history, message))
    if mode == "manual":
        for f in ("prompt.txt", "sheet.jpg"):
            link.put_file(req_dir / f, f"episodes/{ep}/claude/{request}/{f}")
        link.write_json(f"episodes/{ep}/claude/{request}/prompt.json", {"tokens_est": len(prompt) // 3 + 1600, "for": "revise"})
        raise Outcome("waiting_for_answer", "copy the request into claude.ai, then paste the answer in the chat", request=request)
    progress("asking Claude (automatic)")
    try:
        answer, usage = suggest.run_automatic(req_dir, prompt, settings.get("model", "sonnet"))
    except suggest.Resting as e:
        retry = time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime(time.time() + 30 * 60))
        raise Outcome("resting", f"Claude is resting (usage limit); trying again at {retry[11:16]} UTC. {e}"[:300], retry_at=retry)
    return apply_revision(link, job, analyses, answer, usage, "automatic", cfg, request)


def apply_revision(link: Link, job: dict, analyses: list[dict], answer: str, usage: dict, mode: str, cfg: dict,
                   request: str) -> str:
    ep = job["episode"]
    suggest.record_usage(link, ep, {"request": request, "for": "chat", "mode": mode, "at": now(), "laptop": cfg["name"], **usage})
    reply, changes = suggest.parse_revision(answer, {a["src"] for a in analyses}, {a["src"]: a["seconds"] for a in analyses})
    if changes:
        edit = link.read_json(f"episodes/{ep}/edit.json", {}) or {}
        for k, v in changes.items():
            if k in ("long", "short"):
                v = {"segments": [{**s, **({"line_en_from": s["line"]} if s.get("line_en") else {})} for s in v["segments"]]}
            edit[k] = {**(edit.get(k) or {}), **v} if k == "title" else v
        lf = edit.get("lines_from") or {"by": "claude"}
        edit["lines_from"] = {**lf, "by": "claude", "mode": mode}
        link.write_json(f"episodes/{ep}/edit.json", edit)
        link.new_job(ep, "build")
    chat_add(link, ep, {"role": "claude", "text": reply, "changed": sorted(changes)})
    return ("changed " + ", ".join(sorted(changes)) + "; building it again") if changes else "answered (nothing changed)"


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
    if est.get("for") == "revise":  # an answer to a chat message
        result = apply_revision(link, job, analyses, answer, usage, "manual", cfg, request)
    else:
        result = save_suggestion(link, job, analyses, answer, usage, "manual", cfg, request)
    for j in link.jobs():  # the suggest job that waited for this answer is now done
        if j["episode"] == ep and j.get("request") == request and j["state"] == "waiting_for_answer":
            link.update_job(j, state="done", finished=now(), message=result)
    return result


def folder_size(p: Path) -> int:
    return sum(f.stat().st_size for f in p.rglob("*") if f.is_file()) if p.exists() else 0


def link_files(link: Link) -> dict[str, int]:
    """Every file kept in the link (previews, pictures, requests) with its size."""
    pre = getattr(link, "pre", "")  # another tenant counts only its own files; the portal (tenant #1) sees them all
    if hasattr(link, "_rows"):  # Supabase: one request
        return {r["name"][len(pre):]: int(r["data"].get("size", 0)) for r in link._rows(f"{pre}*", "name,data")
                if isinstance(r["data"], dict) and r["data"].get("file")}
    if pre:
        root = Path(link.root) / pre
        return {f.relative_to(root).as_posix(): f.stat().st_size for f in root.rglob("*")
                if f.is_file() and f.suffix not in (".json", ".tmp")} if root.exists() else {}
    root = Path(link.root)  # folder link
    return {f.relative_to(root).as_posix(): f.stat().st_size for f in root.rglob("*")
            if f.is_file() and f.suffix not in (".json", ".tmp")}


def do_storage(link: Link, job: dict | None, cfg: dict, progress=None) -> str:
    """storage.json: space used in Google Drive (clips), in the link (Supabase previews and pictures) and on this
    laptop (full-quality videos), split by video, so the app can say what can be cleared."""
    base = clips.clips_dir()
    drive = {}
    if base:
        u = shutil.disk_usage(base.anchor)  # Drive for desktop reports the account's quota as the drive's size
        days = {d.name: folder_size(d) for d in base.iterdir() if d.is_dir()}
        files = {f"drive:{d.name}/{f.name}": f.stat().st_size for d in base.iterdir() if d.is_dir() for f in d.iterdir() if f.is_file()}
        drive = {"total": u.total, "used": u.used, "free": u.free, "clips": sum(days.values()), "days": days, "files": files}
    sizes = link_files(link)
    by_episode: dict[str, int] = {}
    kinds = {"previews": 0, "pictures": 0, "claude": 0, "other": 0}
    for name, size in sizes.items():
        if name.startswith("episodes/") and "/out/" in name:
            kinds["previews"] += size
            ep = name.split("/")[1]
            by_episode[ep] = by_episode.get(ep, 0) + size
        elif name.startswith(("analysis/", "thumbs/")):
            kinds["pictures"] += size
        elif "/claude/" in name:
            kinds["claude"] += size
        else:
            kinds["other"] += size
    eps = HOME / "episodes"
    full = {d.name: folder_size(d / "out") for d in eps.iterdir() if d.is_dir()} if eps.exists() else {}
    du = shutil.disk_usage(HOME)
    report = {
        "at": now(), "laptop": cfg["name"], "drive": drive,
        "link": {"kind": cfg.get("link"), "total": sum(sizes.values()), "limit": 1_000_000_000 if cfg.get("link") == "supabase" else None,
                 "kinds": kinds, "episodes": by_episode},
        "laptop_disk": {"worker": folder_size(HOME), "full_quality": full, "free": du.free, "total": du.total},
    }
    link.write_json(f"storage/{cfg['name']}.json", report)
    if job is not None or progress is None:  # every report checks the limits (the clean-up reports again itself)
        if auto_cleanup(link, cfg, report):
            return do_storage(link, {"auto": True}, cfg, progress=lambda m: None)
    return f"Drive {drive.get('clips', 0) / 1e6:.0f} MB of clips, link {sum(sizes.values()) / 1e6:.0f} MB, laptop {sum(full.values()) / 1e6:.0f} MB of videos"


def episodes(link: Link, binned: bool = False) -> list[dict]:
    """The studio's videos; those in the bin (deleted in the app, kept 30 days) only with binned=True."""
    return [e for e in (link.read_json(n) for n in link.list("episodes/") if n.endswith("/episode.json"))
            if e and (binned or not e.get("deleted"))]


BIN_DAYS = 30


def purge_episode(link: Link, eid: str) -> int:
    """A video gone for good: its files in the link (edit, previews, jobs, voice recordings) and on this laptop.
    The clips in Google Drive and anything on YouTube are not touched."""
    names = link.list(f"episodes/{eid}/")
    for n in names:
        if not n.endswith("/episode.json"):
            link.delete(n)
    link.delete(f"episodes/{eid}/episode.json")  # last, so a half-done purge still shows in the bin
    local = HOME / "episodes" / eid
    if local.exists():
        shutil.rmtree(local, ignore_errors=True)
    return len(names)


def do_purge(link: Link, job: dict, cfg: dict, progress) -> str:
    """Empty the bin: params episodes = ids (comma-separated) deleted for good now, or none = those past 30 days."""
    want = [x for x in (job.get("params", {}).get("episodes") or "").split(",") if x]
    gone = []
    for e in episodes(link, binned=True):
        d = e.get("deleted")
        if not d:
            continue
        if (e["id"] in want) if want else (time.time() - datetime_ts(d.get("at", "")) > BIN_DAYS * 86400):
            progress(f"deleting {e.get('name', e['id'])} for good")
            purge_episode(link, e["id"])
            gone.append(e.get("name", e["id"]))
    return f"{len(gone)} video(s) deleted for good" + (": " + ", ".join(gone[:5]) if gone else "")


def empty_bin(link: Link) -> None:
    """Every so often: videos in the bin for more than 30 days are deleted for good."""
    old = [e for e in episodes(link, binned=True) if e.get("deleted")
           and time.time() - datetime_ts(e["deleted"].get("at", "")) > BIN_DAYS * 86400]
    for e in old:
        purge_episode(link, e["id"])
        log(f"bin: {e.get('name', e['id'])} deleted for good after {BIN_DAYS} days")


CLIP_BIN_DAYS = 30


def clip_users(link: Link, src: str) -> list[str]:
    """Videos still being worked on (not in the bin, not yet on YouTube) that use this clip."""
    out = []
    for e in episodes(link):
        if e.get("status") == "uploaded":
            continue
        edit = link.read_json(f"episodes/{e['id']}/edit.json", {}) or {}
        used = set(e.get("clips", [])) | {seg.get("src") for k in ("long", "short") for seg in (edit.get(k) or {}).get("segments", [])}
        if src in used:
            out.append(e.get("name", e["id"]))
    return out


def purge_clip(link: Link, src: str) -> str:
    """A clip gone for good: the file (Drive for desktop moves it to Google Drive's Trash, kept there 30 more days),
    its picture and small copy in the link, and its place in the clip list. "" when done, else why it was kept."""
    users = clip_users(link, src)
    if users:
        return f"kept: used by {', '.join(users[:3])}"
    try:
        f = clips.resolve(src)
        if f.exists():
            f.unlink()
    except Exception as e:
        return f"kept: {e}"
    data = link.read_json("clips.json", {}) or {}
    for day, items in list((data.get("days") or {}).items()):
        for c in [c for c in items if c.get("src") == src]:
            for name in (c.get("thumb"), c.get("proxy")):
                if name:
                    link.delete(name)
            items.remove(c)
        if not items:
            data["days"].pop(day)
    link.write_json("clips.json", data)
    return ""


def do_clip_purge(link: Link, job: dict, cfg: dict, progress) -> str:
    """clip_purge srcs=<a|b|…>: clips in the bin deleted for good now (none: those in the bin over 30 days)."""
    want = [x for x in (job.get("params", {}).get("srcs") or "").split("|") if x]
    bin_ = link.read_json("clipbin.json", {}) or {}
    old = lambda v: time.time() - datetime_ts((v or {}).get("at", "")) > CLIP_BIN_DAYS * 86400
    due = [src for src, v in bin_.items() if (src in want if want else old(v))]
    gone, kept = [], []
    for src in due:
        progress(f"deleting {src.split('/')[-1]} for good")
        why = purge_clip(link, src)
        if why:
            kept.append(f"{src.split('/')[-1]} ({why})")
        else:
            gone.append(src)
    if gone:
        latest = link.read_json("clipbin.json", {}) or {}  # the app may have changed it meanwhile
        for src in gone:
            latest.pop(src, None)
        link.write_json("clipbin.json", latest)
    return (f"{len(gone)} clip(s) deleted for good (in Google Drive's Trash for 30 days)" +
            (f"; {len(kept)} kept: {', '.join(kept[:3])}" if kept else ""))


def empty_clip_bin(link: Link) -> None:
    """Every so often: clips in the bin for over 30 days are deleted for good."""
    bin_ = link.read_json("clipbin.json", {}) or {}
    if any(time.time() - datetime_ts((v or {}).get("at", "")) > CLIP_BIN_DAYS * 86400 for v in bin_.values()):
        log("clip bin:", do_clip_purge(link, {"params": {}}, {}, lambda m: None))


def in_bin(link: Link, job: dict) -> str:
    """A job for a video that is in the bin waits for nothing: it is not done (restore the video to use it)."""
    if job.get("episode", "_app") == "_app" or job.get("type") == "purge":
        return ""
    info = link.read_json(f"episodes/{job['episode']}/episode.json") or {}
    return "this video is in the bin (deleted in the app): restore it from Videos → Bin to work on it" if info.get("deleted") else ""


def archive_episode(link: Link, ep: dict, cfg: dict, progress) -> str:
    """Copy the clips, full-quality videos and the edit to this laptop's archive, check the copies, then free Drive
    (clips to Drive's Trash, if no other live video uses them) and the link (previews). The video can be rebuilt
    from the archive."""
    eid = ep["id"]
    dest = clips.ARCHIVE / eid
    (dest / "clips").mkdir(parents=True, exist_ok=True)
    progress(f"archiving {ep.get('name', eid)}")
    copied = []
    for src in ep.get("clips", []):
        p = clips.resolve(src)
        target = dest / "clips" / src.split(":", 1)[1]
        target.parent.mkdir(parents=True, exist_ok=True)
        if p.exists() and p != target:
            shutil.copy2(p, target)
            if target.stat().st_size != p.stat().st_size:
                raise RuntimeError(f"copy of {p.name} is incomplete; nothing was deleted")
            copied.append((src, p))
    out = HOME / "episodes" / eid / "out"
    if out.exists():
        for f in out.glob("*.mp4"):
            shutil.copy2(f, dest / f.name)
    for name in ("episode.json", "edit.json", "build.json"):
        data = link.read_json(f"episodes/{eid}/{name}")
        if data:
            (dest / name).write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    live = [e for e in episodes(link, binned=True) if e["id"] != eid and not e.get("archived")]
    freed = 0
    for src, p in copied:
        if not any(src in e.get("clips", []) for e in live) and clips.clips_dir() and str(p).startswith(str(clips.clips_dir())):
            freed += p.stat().st_size
            p.unlink()  # Drive for desktop moves it to Drive's Trash
    for f in link.list(f"episodes/{eid}/out/"):
        link.delete(f)
    if out.exists():
        shutil.rmtree(out)
    ep["archived"] = {"at": now(), "laptop": cfg["name"], "folder": str(dest)}
    link.write_json(f"episodes/{eid}/episode.json", ep)
    return f"{ep.get('name', eid)}: archived on {cfg['name']}, {freed / 1e6:.0f} MB freed in Drive"


def do_archive(link: Link, job: dict, cfg: dict, progress) -> str:
    """Archive one video (the job's episode) or, with params which=uploaded, every video already on YouTube."""
    if job.get("params", {}).get("which") == "uploaded":
        todo = [e for e in episodes(link) if e.get("status") == "uploaded" and not e.get("archived")]
    else:
        e = link.read_json(f"episodes/{job['episode']}/episode.json")
        todo = [e] if e and not e.get("archived") else []
    msgs = [archive_episode(link, e, cfg, progress) for e in todo]
    do_storage(link, None, cfg)
    return "; ".join(msgs) or "nothing to archive"


AUTO_START, AUTO_TARGET = 0.80, 0.70  # clean up at 80 % full, down to 70 %


def auto_cleanup(link: Link, cfg: dict, report: dict) -> list[str]:
    """When the link (Supabase, free 1 GB) or Drive (free 15 GB) passes 80 %, free space automatically, oldest first,
    only from videos already on YouTube or archived: previews in the link; archiving in Drive."""
    settings = (link.read_json("settings.json", {}) or {}).get("storage", {})
    if settings.get("auto") is False:
        return []
    start = settings.get("start", AUTO_START)
    done = []
    eps = sorted(episodes(link), key=lambda e: e.get("ready_at") or e.get("created", ""))
    lk = report["link"]
    if lk.get("limit") and lk["total"] > lk["limit"] * start:
        target, total = lk["limit"] * settings.get("target", AUTO_TARGET), lk["total"]
        for e in eps:
            if total <= target:
                break
            if e.get("status") == "uploaded" or e.get("archived"):
                size = lk["episodes"].get(e["id"], 0)
                if size:
                    for f in link.list(f"episodes/{e['id']}/out/"):
                        link.delete(f)
                    total -= size
                    done.append(f"previews of {e.get('name', e['id'])}")
        for name in link.list("episodes/"):  # old Claude request packs (pictures, prompts) after 30 days
            if total <= target:
                break
            if "/claude/" in name and name.endswith(".jpg"):
                job_id = name.split("/claude/")[1].split("/")[0]
                if job_id[:8] < time.strftime("%Y%m%d", time.gmtime(time.time() - 30 * 86400)):
                    link.delete(name)
                    done.append("an old Claude picture sheet")
    dr = report.get("drive") or {}
    if dr.get("total") and dr["used"] > dr["total"] * start:
        for e in eps:
            if e.get("status") == "uploaded" and not e.get("archived"):
                done.append(archive_episode(link, e, cfg, lambda m: log(" ", m)))
                if shutil.disk_usage(clips.clips_dir().anchor).used <= dr["total"] * AUTO_TARGET:
                    break
    if done:
        log("automatic clean-up:", "; ".join(done))
        hist = link.read_json("storage-cleanups.json", []) or []
        link.write_json("storage-cleanups.json", (hist + [{"at": now(), "laptop": cfg["name"], "done": done}])[-50:])
    return done


def do_clear(link: Link, job: dict, cfg: dict, progress) -> str:
    """Free space for videos that are on YouTube (episode status "uploaded"): what = previews | laptop | clips.
    Clips go to Google Drive's Trash (Drive for desktop); emptying the Trash is done in Drive."""
    what = job.get("params", {}).get("what")
    done = 0
    for name in link.list("episodes/"):
        if not name.endswith("/episode.json"):
            continue
        info = link.read_json(name) or {}
        if info.get("status") != "uploaded":
            continue
        ep = info["id"]
        if what == "previews":
            for f in link.list(f"episodes/{ep}/out/"):
                link.delete(f)
                done += 1
        elif what == "laptop":
            out = HOME / "episodes" / ep / "out"
            if out.exists():
                shutil.rmtree(out)
                done += 1
        elif what == "clips":
            for src in info.get("clips", []):
                still_needed = any((link.read_json(n) or {}).get("status") != "uploaded" and src in (link.read_json(n) or {}).get("clips", [])
                                   for n in link.list("episodes/") if n.endswith("/episode.json"))
                p = clips.resolve(src)
                if not still_needed and p.exists():
                    p.unlink()  # Drive for desktop moves it to Drive's Trash
                    done += 1
        else:
            raise RuntimeError("what to clear? previews, laptop or clips")
    do_storage(link, None, cfg)
    return f"cleared {done} item(s)"


def do_youtube(link: Link, job: dict, cfg: dict, progress) -> str:
    """youtube channel=<id> action=test|connect|disconnect, on one laptop (params.laptop).
    test: ask YouTube for the channel's name and numbers with this laptop's saved access.
    connect: open Google's sign-in in this laptop's browser (someone must be at the laptop) and keep the access.
    exchange code=<one-time code> redirect=<the app's /connect address>: finish a connection made in the app on any
    phone or computer (the owner signed in there); the code is wiped from the job straight away.
    disconnect: forget this laptop's access for the channel.
    The result goes to youtube-status.json (per channel, per laptop) for the Channels page."""
    import youtube
    youtube.CHANNELS.clear()
    youtube.CHANNELS.update({c["id"]: c["name"] for c in sync_channels(link)})
    p = job.get("params", {})
    ch, action = p.get("channel", ""), p.get("action", "test")
    if ch not in youtube.CHANNELS:
        raise RuntimeError(f"no channel {ch!r} in the channel list")
    entry = {"checked": now(), "action": action}
    try:
        if action == "disconnect":
            (youtube.TOKENS / f"{ch}.json").unlink(missing_ok=True)
            entry.update(ok=False, connected=False, message="access removed on this laptop")
        else:
            if action == "connect":
                progress("Google's sign-in is open in this laptop's browser: choose the channel's account")
                youtube.connect(ch)
            elif action == "branding":
                # the channel's banner and watermark from its art folder (<folder>/brand/); YouTube lets no app set
                # the profile picture, so that one stays a YouTube Studio step
                import channels as chs
                art = json.loads(os.environ["MF_ART_DIRS"]) if os.environ.get("MF_ART_DIRS") else None
                folder = (ROOT / (chs.by_id().get(ch, {}).get("folder") or ch) if art is None
                          else Path(art.get(ch) or ROOT / "resources" / "no-art")) / "brand"
                done = []
                which = p.get("which", "banner")  # "banner" (the logo goes into the videos instead), or "both"
                banner, mark = folder / "banner-2560x1440.png", folder / "watermark-150.png"
                if which == "banner":
                    mark = folder / "-no-watermark-"
                if not banner.exists() and not mark.exists():
                    raise RuntimeError("no banner or watermark for this channel yet (Art studio, or ask Merry Frames: "
                                       "Channels → Ask for a logo)")
                yt = youtube.YouTube(ch)
                if banner.exists():
                    progress("sending the banner")
                    yt.set_banner(banner)
                    done.append("banner")
                if mark.exists():
                    progress("sending the watermark")
                    yt.set_watermark(mark)
                    done.append("watermark")
                entry["branding"] = {"set": done, "at": now()}
            elif action == "unwatermark":
                progress("taking YouTube's watermark off")
                youtube.YouTube(ch).unset_watermark()
                entry["branding"] = {"set": ["no watermark"], "at": now()}
            elif action == "exchange":
                code, redirect = p.get("code", ""), p.get("redirect", "")
                job["params"] = {k: v for k, v in p.items() if k != "code"}  # used once; not left in the link
                link.update_job(job)
                if not code or not redirect:
                    raise RuntimeError("the sign-in did not come back complete; press Connect again")
                progress("finishing the connection")
                youtube.exchange(ch, code, redirect)
            yt = youtube.YouTube(ch)
            d = yt.get("channels", {"part": "snippet,statistics", "mine": "true"})
            item = (d.get("items") or [{}])[0]
            stats = item.get("statistics", {})
            entry.update(ok=True, connected=True, title=item.get("snippet", {}).get("title"), channel_id=item.get("id"),
                         subscribers=stats.get("subscriberCount"), videos=stats.get("videoCount"),
                         views=stats.get("viewCount"),
                         message=("YouTube's watermark taken off" if entry.get("branding", {}).get("set") == ["no watermark"]
                                  else "banner and watermark updated on YouTube" if entry.get("branding", {}).get("set") == ["banner", "watermark"]
                                  else f"{' and '.join(entry['branding']['set'])} updated on YouTube") if entry.get("branding") else "connected and working")
    except Exception as e:
        entry.update(ok=False, connected=(youtube.TOKENS / f"{ch}.json").exists(), message=str(e)[:300])
    status = link.read_json("youtube-status.json", {}) or {}
    status.setdefault(ch, {})[cfg["name"]] = entry
    link.write_json("youtube-status.json", status)
    if not entry["ok"] and action != "disconnect":
        raise RuntimeError(entry["message"])
    return f"{youtube.CHANNELS[ch]}: {entry['message']}"


_WHISPER = {}


def do_transcribe(link: Link, job: dict, cfg: dict, progress) -> str:
    """transcribe rec=<rec/file> [lang=ta]: write down what was said in a voice recorded in the app, on this laptop
    (faster-whisper, no internet, no AI subscription). The text goes back in the job ("text") and the app puts it in
    the piece's line for the family to check; it then becomes the subtitles."""
    from faster_whisper import WhisperModel
    from common import MODELS
    p = job.get("params", {})
    name = f"episodes/{job['episode']}/{p.get('rec', '')}"
    local = HOME / "episodes" / job["episode"] / "rec" / Path(p.get("rec", "")).name
    if not (local.exists() or link.get_file(name, local)):
        raise RuntimeError("the recording was not found")
    size = p.get("model", "medium")
    if size not in _WHISPER:  # kept loaded: the next recording is quick
        progress("loading the speech model (once)")
        _WHISPER[size] = WhisperModel(size, device="cpu", compute_type="int8", download_root=str(MODELS))
    progress("listening to the recording")
    segments, _ = _WHISPER[size].transcribe(str(local), language=p.get("lang", "ta"), vad_filter=True, beam_size=5)
    text = " ".join(s.text.strip() for s in segments).strip()
    link.update_job(job, text=text)
    return text or "no words heard"


def do_voice_setup(link: Link, job: dict, cfg: dict, progress) -> str:
    """voice_setup laptop=<name>: install My voice (Applio, its Python and models; tools/setup_myvoice.py, about
    3.5 GB) on this laptop, from the app. Only the laptop named takes it (link.claim_next)."""
    import myvoice
    if myvoice.installed():
        return f"My voice is already installed on {cfg['name']}"
    py = Path(sys.executable)
    py = py.with_name("python.exe") if py.with_name("python.exe").exists() else py
    progress("installing My voice: downloading the voice tools (about 3.5 GB; 30-60 minutes)", 2)
    proc = subprocess.Popen([str(py), "-u", str(ROOT / "tools" / "setup_myvoice.py")], cwd=ROOT, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace",
                            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    tail: list[str] = []
    steps = 0
    for line in proc.stdout:
        line = line.strip()
        if not line:
            continue
        tail = (tail + [line])[-15:]
        if line.startswith((">", "downloading")):
            steps += 1
            progress(f"installing My voice: {line.lstrip('> ')[:120]}", min(95, 2 + steps * 6))
    if proc.wait() != 0 or not myvoice.installed():
        raise RuntimeError("installing My voice stopped:\n" + "\n".join(tail))
    return f"My voice installed on {cfg['name']}"


def do_yt_access(link: Link, job: dict, cfg: dict, progress) -> str:
    """An admin switched YouTube uploads with Merry Frames' Google Cloud on or off for a studio (Tenants): hand the
    client out or take it back now (tools/ytaccess.py). Only the project laptop, for tenant #1."""
    import ytaccess
    if getattr(link, "pre", "") or not PROJECT:
        raise RuntimeError("only Merry Frames' project laptop hands out YouTube access")
    progress("updating which studios may upload with Merry Frames' Google Cloud")
    return ytaccess.deliver(link)


def do_art_deliver(link: Link, job: dict, cfg: dict, progress) -> str:
    """Merry Frames' admins changed what art a studio's channel has (More → Art library): refresh the library and
    copy each studio exactly its given parts (tools/artlib.py). Only a portal laptop, for tenant #1, does this."""
    import artlib
    if getattr(link, "pre", "") or not PROJECT:
        raise RuntimeError("only Merry Frames' project laptop gives out art")
    progress("updating the art library")
    lib = artlib.publish(link)
    progress("copying the given art to the studios")
    return f"{lib}; {artlib.deliver(link)}"


def do_art(link: Link, job: dict, cfg: dict, progress) -> str:
    """art action=gallery|refine|apply|reject (the Art studio, tools/art.py).
    refine item=<item> request=<text>: Claude edits a copy and the laptop renders a preview (needs Claude Code here).
    apply / reject id=<proposal>: on the laptop that made the proposal (params.laptop)."""
    import art
    import suggest
    p = job.get("params", {})
    action = p.get("action", "gallery")
    if action == "gallery":
        art.gallery(link)
        return "art shared with the app"
    data = link.read_json("art.json", {}) or {}
    props = data.get("proposals", [])
    if action == "refine":
        item = p.get("item", "")
        if item not in art.ITEMS:
            raise RuntimeError(f"unknown art item {item!r}")
        if not shutil.which("claude"):
            raise RuntimeError("Claude Code is not on this laptop; the Art studio needs it")
        model = ((link.read_json("settings.json", {}) or {}).get("claude") or {}).get("model", "sonnet")
        work = HOME / "art" / job["id"]
        progress("Claude is changing a copy of the art")
        try:
            said, files, usage = art.propose(item, p.get("request", ""), work, model)
        except suggest.Resting as e:
            raise Outcome("resting", str(e)) from None
        suggest.record_usage(link, "_app", {**usage, "what": f"art: {item}", "at": now()})
        progress("sending the preview")
        shared = []
        for f in files:
            name = f"art/proposals/{job['id']}{f.suffix}"
            link.put_file(f, name)
            shared.append(name)
        data = link.read_json("art.json", {}) or {}
        data.setdefault("proposals", []).insert(0, {
            "id": job["id"], "item": item, "request": p.get("request", ""), "said": said, "files": shared,
            "laptop": cfg["name"], "made": now(), "state": "proposed"})
        link.write_json("art.json", data)
        return "a preview is ready in the Art studio"
    prop = next((x for x in props if x["id"] == p.get("id")), None)
    if not prop:
        raise RuntimeError("that proposal is not in the list")
    if action == "apply":
        progress("putting the new art in place and rebuilding")
        result = art.apply(prop["item"], HOME / "art" / prop["id"])
        prop.update(state="used", used=now())
    else:
        prop.update(state="rejected")
        result = "set aside"
    link.write_json("art.json", {**data, "proposals": props})
    if action == "apply":
        art.gallery(link)
    return result


def do_move_files(link: Link, job: dict, cfg: dict, progress) -> str:
    """move_files: the studio switched to keeping big files on the laptop; move the ones already in Supabase (the
    editor's clip copies and drafts) to this laptop, leaving a note (and a small copy of each draft for phones)."""
    import localfiles
    if not isinstance(link, localfiles.LaptopFirst):
        raise RuntimeError("first choose Settings → Where big files are kept → On this studio's laptop (Supabase link only)")
    moved, freed = 0, 0
    names = [n for n in link.list("") if localfiles.kept_here(n, link.phone_copies)]
    for name in names:
        note = link.read_json(name) or {}
        if not note.get("file") or note.get("local"):
            continue
        tmp = HOME / "moving" / Path(name).name
        if not link.base.get_file(name, tmp):
            continue
        progress(f"moving {name} ({moved + 1})")
        link.base.delete(name)
        link.put_file(tmp, name)
        freed += int(note.get("size", 0)) - int((link.read_json(name) or {}).get("phone_size", 0))
        tmp.unlink(missing_ok=True)
        moved += 1
    return f"moved {moved} file(s) to {cfg['name']}; about {freed // 1_000_000} MB freed in Supabase"


def make_backup(base: Link) -> str:
    """Today's backup (tools/backup.py): on this laptop and in Google Drive (Merry-Frames-Backups next to the clips);
    the newest 14 kept in each; backups.json tells the app when and how big."""
    import backup
    folders = [BASE_HOME / "backups"]
    lib = clips._library()
    if clips.in_drive(lib):
        folders.append(lib.parent / "Merry-Frames-Backups")
    info = backup.make(base, folders, BASE_HOME)
    for f in folders:
        backup.prune(f, 14)
    base.write_json("backups.json", {"last": now(), "laptop": CONFIG_NAME[0], **info})
    return f"backup {info['file']}: {info['rows']} records, {info['files']} files, {info['size'] // 1000} KB, {len(info['copies'])} copies"


def make_usage(base: Link) -> str:
    """usage.json: each studio's share of the free Supabase space (tools/usage.py), for the portal's Usage page."""
    import backup
    import usage
    report = usage.measure(backup.rows(base))
    report.update(at=now(), laptop=CONFIG_NAME[0], database_exact=usage.exact_database(base))
    base.write_json("usage.json", report)
    t, lim = report["total"], report["limits"]
    return (f"usage: files {t['files'] / 1024 ** 2:.0f} of {lim['files'] / 1024 ** 2:.0f} MB, "
            f"database about {(report['database_exact'] or t['database']) / 1024 ** 2:.1f} of {lim['database'] / 1024 ** 2:.0f} MB, "
            f"{len(report['studios'])} studio(s)")


def whole_link(link: Link) -> Link:
    """The whole link, under any studio's view of it."""
    while "base" in vars(link):
        link = vars(link)["base"]
    return link


def do_usage(link: Link, job: dict, cfg: dict, progress) -> str:
    """usage: measure every studio's use of the free Supabase space now (portal laptops only)."""
    if CONFIG_TENANT[0] not in ("", "merryframes"):
        raise RuntimeError("usage is measured by Merry Frames' laptops")
    progress("measuring each studio's space")
    return make_usage(whole_link(link))


def do_backup(link: Link, job: dict, cfg: dict, progress) -> str:
    """backup: one now (any Merry Frames laptop: the backup holds every studio)."""
    if CONFIG_TENANT[0] not in ("", "merryframes"):
        raise RuntimeError("backups are made by Merry Frames' laptops")
    progress("backing up everything in the link")
    return make_backup(whole_link(link))


def do_make_short(link: Link, job: dict, cfg: dict, progress) -> str:
    """make_short [target=40] [replace=1]: a Short from the long video's pieces (tools/autotrim.short_from_long),
    then a draft of it."""
    ep = job["episode"]
    edit = link.read_json(f"episodes/{ep}/edit.json") or {}
    if not (edit.get("long") or {}).get("segments"):
        raise RuntimeError("this video has no long video to make a Short from")
    if edit.get("short") and job.get("params", {}).get("replace") != "1":
        raise RuntimeError("this video already has a Short (ask again with replace=1 to make a new one)")
    progress("looking for the liveliest moments")
    do_analyse(link, {**job, "params": {}}, cfg, progress)
    found = {}
    for seg in edit["long"]["segments"]:
        if seg["src"] not in found and not clips.is_photo(seg["src"]):
            day, stem = analysis_name(seg["src"])
            found[seg["src"]] = link.read_json(f"analysis/{day}/{stem}.json")
    target = float(job.get("params", {}).get("target", 40))
    pieces = autotrim.short_from_long(edit["long"]["segments"], {k: v for k, v in found.items() if v}, target)
    if not pieces:
        raise RuntimeError("no piece long enough for a Short")
    latest = link.read_json(f"episodes/{ep}/edit.json") or edit
    latest["short"] = {"segments": pieces}
    link.write_json(f"episodes/{ep}/edit.json", latest)
    link.new_job(ep, "build", only="short")
    total = sum(p["out"] - p["in"] for p in pieces)
    return f"a Short of {len(pieces)} pieces, about {round(total)} s; a draft is being built"


def do_make_shorts(link: Link, job: dict, cfg: dict, progress) -> str:
    """make_shorts [count=3] [target=35]: several Shorts from the long video, each the best moment not used by another
    (tools/autotrim.shorts_from_long). Each becomes its own short-only video (episodes/<id>-s<n>, "parent": this
    video), with its own draft, editor, captions, approval per channel and upload."""
    import autotrim
    ep = job["episode"]
    params = job.get("params", {})
    edit = link.read_json(f"episodes/{ep}/edit.json") or {}
    info = link.read_json(f"episodes/{ep}/episode.json") or {}
    if not (edit.get("long") or {}).get("segments"):
        raise RuntimeError("this video has no long video to make Shorts from")
    count = max(1, min(8, int(params.get("count", 3))))
    progress("looking for the liveliest moments")
    do_analyse(link, {**job, "params": {}}, cfg, progress)
    found = {}
    for seg in edit["long"]["segments"]:
        if seg["src"] not in found and not clips.is_photo(seg["src"]):
            day, stem = analysis_name(seg["src"])
            found[seg["src"]] = link.read_json(f"analysis/{day}/{stem}.json")
    moments = autotrim.shorts_from_long(edit["long"]["segments"], {k: v for k, v in found.items() if v}, count,
                                        float(params.get("target", 35)))
    if not moments:
        raise RuntimeError("no stretch of the video is long enough for a Short (15 s or more)")
    names = set(link.list("episodes/"))
    n, made = 0, []
    keep = ("title", "voice", "crisp", "music", "mix", "description", "tags", "bumpers", "channel", "day", "logo", "bands")
    for m in moments:
        n += 1
        while f"episodes/{ep}-s{n}/episode.json" in names:
            n += 1
        child = f"{ep}-s{n}"
        used = list(dict.fromkeys(p["src"] for p in m["pieces"]))
        link.write_json(f"episodes/{child}/edit.json", {**{k: edit[k] for k in keep + ("lines_from", "request") if k in edit},
                                                         "short": {"segments": m["pieces"]}, "hook": False})
        link.write_json(f"episodes/{child}/episode.json", {
            "id": child, "name": f"{info.get('name', ep)} · Short {n}", "clips": used, "context": info.get("context", ""),
            "created": now(), "status": "editing", "channels": info.get("channels") or [], "plan_day": info.get("plan_day"),
            "parent": ep, "score": m["score"], "moment_at": m["at"]})
        link.new_job(child, "build")
        made.append(f"Short {n} (score {m['score']}, from {int(m['at'] // 60)}:{int(m['at'] % 60):02d})")
    fewer = f" (only {len(made)} moment(s) lively enough)" if len(made) < count else ""
    return f"{len(made)} Shorts made{fewer}, drafts being built: " + ", ".join(made)


def do_yt_library(link: Link, job: dict, cfg: dict, progress) -> str:
    """yt_library [channel=<id>]: every video of each connected channel (or one) from YouTube, into
    youtube/<channel>.json for the YouTube page; videos the studio made are linked to their video in the app."""
    import youtube
    youtube.CHANNELS.clear()
    youtube.CHANNELS.update({c["id"]: c["name"] for c in sync_channels(link)})
    only = job.get("params", {}).get("channel")
    ours = {}
    for e in episodes(link):
        for ch, kinds in (e.get("uploads") or {}).items():
            for kind, u in (kinds or {}).items():
                if u and u.get("id"):
                    ours[u["id"]] = {"episode": e["id"], "kind": kind}
    done = []
    for ch in youtube.connected():
        if ch not in youtube.CHANNELS or (only and ch != only):
            continue
        progress(f"{youtube.CHANNELS[ch]}: reading its videos from YouTube")
        lib = youtube.YouTube(ch).library()
        for v in lib["videos"]:
            if v["id"] in ours:
                v["studio"] = ours[v["id"]]
                v["short"] = v["short"] or ours[v["id"]]["kind"] == "short"
        lib["fetched"] = now()
        link.write_json(f"youtube/{ch}.json", lib)
        # each video's views per day, kept 120 days: how fast a new video takes off (the app's Insights)
        hist = link.read_json(f"youtube/{ch}-history.json", {}) or {}
        today = time.strftime("%Y-%m-%d")
        hist[today] = {v["id"]: v["views"] for v in lib["videos"]}
        for old in sorted(hist)[:-120]:
            del hist[old]
        link.write_json(f"youtube/{ch}-history.json", hist)
        done.append(f"{youtube.CHANNELS[ch]}: {lib['count']} videos")
    if not done:
        raise RuntimeError("no channel is connected on this laptop (Channels → Connect)")
    return "; ".join(done)


def do_yt_video(link: Link, job: dict, cfg: dict, progress) -> str:
    """yt_video channel=<id> video=<YouTube id> action=edit|privacy|thumbnail|delete: change one video on YouTube
    (edit: title, description; privacy: public|unlisted|private; thumbnail: file=<link name of the picture>), then
    update it in youtube/<channel>.json."""
    import youtube
    p = job.get("params", {})
    ch, vid, action = p.get("channel", ""), p.get("video", ""), p.get("action", "")
    if ch not in youtube.connected():
        raise RuntimeError(f"{ch} is not connected on this laptop")
    yt = youtube.YouTube(ch)
    if action == "edit":
        progress("changing the title and description")
        yt.update_video(vid, title=p.get("title"), description=p.get("description"))
    elif action == "privacy":
        if p.get("privacy") not in ("public", "unlisted", "private"):
            raise RuntimeError("privacy is public, unlisted or private")
        progress(f"making it {p['privacy']}")
        yt.update_video(vid, privacy=p["privacy"])
    elif action == "thumbnail":
        name = p.get("file", "")
        local = HOME / "yt-thumbs" / Path(name).name
        if not link.get_file(name, local):
            raise RuntimeError("the picture did not arrive")
        progress("sending the new thumbnail")
        yt.set_thumbnail(vid, local)
        link.delete(name)
    elif action == "delete":
        progress("deleting it from YouTube")
        yt.delete(vid)
    else:
        raise RuntimeError(f"unknown action {action!r}")
    lib = link.read_json(f"youtube/{ch}.json", {}) or {}
    vids = lib.get("videos", [])
    fresh = None if action == "delete" else yt.video(vid)
    keep = next((v for v in vids if v["id"] == vid), {})
    if fresh and keep.get("studio"):
        fresh["studio"] = keep["studio"]
    lib["videos"] = [fresh if v["id"] == vid else v for v in vids if v["id"] != vid or fresh]
    lib["count"] = len(lib["videos"])
    link.write_json(f"youtube/{ch}.json", lib)
    if action == "delete":  # the studio's own record of it, so the Upload list offers it again
        for e in episodes(link):
            ups = e.get("uploads") or {}
            for kind, u in list((ups.get(ch) or {}).items()):
                if u and u.get("id") == vid:
                    del ups[ch][kind]
                    link.write_json(f"episodes/{e['id']}/episode.json", e)
    return {"edit": "title and description changed", "privacy": f"now {p.get('privacy')}", "thumbnail": "new thumbnail sent",
            "delete": "deleted from YouTube"}[action]


TRANSLATE_SYSTEM = ("You translate short voice-over lines and captions for a Tamil family's farm videos on YouTube. "
                    "Natural, simple spoken language; same meaning; names kept. Answer only with the numbered lines.")


def do_translate(link: Link, job: dict, cfg: dict, progress) -> str:
    """translate request=<the numbered lines and what to do>: Claude Code on this laptop translates (the family's own
    subscription); the answer goes to episodes/<id>/translate/<job>.txt for the app to put into the pieces.
    The copy-paste way (claude.ai) needs no laptop at all."""
    import tempfile
    ep = job["episode"]
    st = studio(link)
    if st is not None and not (st.get("plan") or {}).get("claude"):
        raise RuntimeError("this studio's plan does not include Claude on the laptop: use the copy-paste way")
    request = job.get("params", {}).get("request", "")
    if not request.strip():
        raise RuntimeError("nothing to translate")
    model = ((link.read_json("settings.json", {}) or {}).get("claude") or {}).get("model", "sonnet")
    progress("asking Claude to translate")
    with tempfile.TemporaryDirectory() as tmp:
        answer, usage = suggest.run_automatic(Path(tmp), request, model, system=TRANSLATE_SYSTEM, sheet=False)
    suggest.record_usage(link, ep, {"request": job["id"], "for": "translate", "mode": "automatic", "at": now(),
                                    "laptop": cfg["name"], **usage})
    (HOME / "translate").mkdir(parents=True, exist_ok=True)
    out = HOME / "translate" / f"{job['id']}.txt"
    out.write_text(answer, encoding="utf-8")
    link.put_file(out, f"episodes/{ep}/translate/{job['id']}.txt")
    return f"translated ({answer.count(chr(10)) + 1} lines); check them in the app"


IDEAS_SYSTEM = ("You help a Tamil family plan their farm YouTube channel. You get the channel's own numbers and plan. "
                "Answer only with the JSON asked for: no other text.")


def parse_ideas(answer: str) -> list[dict]:
    """Claude's ideas: the JSON list in the answer (with or without a code fence), cleaned to the fields the app
    shows; [] when there is none."""
    a, b = answer.find("["), answer.rfind("]")
    if a < 0 or b <= a:
        return []
    try:
        raw = json.loads(answer[a:b + 1])
    except ValueError:
        return []
    out = []
    for x in raw if isinstance(raw, list) else []:
        if not isinstance(x, dict) or not (x.get("title_ta") or x.get("title_en")):
            continue
        shots = [str(sh).strip() for sh in (x.get("shots") or []) if str(sh).strip()][:8]
        out.append({"title_ta": str(x.get("title_ta") or "").strip(), "title_en": str(x.get("title_en") or "").strip(),
                    "kind": "short" if str(x.get("kind", "")).lower().startswith("short") else "long",
                    "shots": shots, "why": str(x.get("why") or "").strip()})
    return out[:8]


def do_ideas(link: Link, job: dict, cfg: dict, progress) -> str:
    """ideas channel=<id> request=<…>: Claude Code on this laptop (the family's subscription) suggests what to film
    next from the channel's own numbers (the request is built in the app: web/src/components/film-next.tsx); the
    ideas go to ideas/<channel>.json. The copy-paste way (claude.ai) needs no laptop."""
    import tempfile
    p = job.get("params", {})
    st = studio(link)
    if st is not None and not (st.get("plan") or {}).get("claude"):
        raise RuntimeError("this studio's plan does not include Claude on the laptop: use the copy-paste way")
    request, ch = p.get("request", ""), p.get("channel", "")
    if not request.strip() or not ch:
        raise RuntimeError("nothing to ask")
    model = ((link.read_json("settings.json", {}) or {}).get("claude") or {}).get("model", "sonnet")
    progress("asking Claude what to film next")
    with tempfile.TemporaryDirectory() as tmp:
        answer, usage = suggest.run_automatic(Path(tmp), request, model, system=IDEAS_SYSTEM, sheet=False)
    suggest.record_usage(link, "_app", {"request": job["id"], "for": "ideas", "mode": "automatic", "at": now(),
                                        "laptop": cfg["name"], **usage})
    ideas = parse_ideas(answer)
    if not ideas:
        raise RuntimeError("Claude's answer had no ideas in it; try again")
    link.write_json(f"ideas/{ch}.json", {"at": now(), "by": "claude", "mode": "automatic", "laptop": cfg["name"], "ideas": ideas})
    return f"{len(ideas)} idea(s) from Claude"


def do_music(link: Link, job: dict, cfg: dict, progress) -> str:
    """music remove=<file>: take a track out of the shared library (videos already made keep their sound).
    music fetch=<url> name=<file> credit=<text>: download a free track found in the app (Openverse: CC0 or CC BY)
    into the library; its credit line (needed for CC BY) is kept in music-credits.json for the descriptions."""
    params = job.get("params", {})
    if params.get("fetch"):
        import urllib.request
        name = Path(params.get("name") or "track.mp3").name
        local = MUSIC / name
        MUSIC.mkdir(parents=True, exist_ok=True)
        progress(f"downloading {name}")
        req = urllib.request.Request(params["fetch"], headers={"user-agent": "MerryFramesStudio/1.0"})
        with urllib.request.urlopen(req, timeout=120) as r:
            data = r.read(50 * 1024 * 1024 + 1)
        if len(data) > 50 * 1024 * 1024:
            raise RuntimeError("the track is over 50 MB")
        local.write_bytes(data)
        link.put_file(local, f"music/{name}")
        credits = link.read_json("music-credits.json", {}) or {}
        credits[name] = {"credit": params.get("credit", ""), "license": params.get("license", ""), "page": params.get("page", "")}
        link.write_json("music-credits.json", credits)
        return f"added the music {name}"
    name = Path(params.get("remove", "")).name
    if not name:
        raise RuntimeError("which track? (remove=<file>, or fetch=<url>)")
    link.delete(f"music/{name}")
    (MUSIC / name).unlink(missing_ok=True)
    (MUSIC_INBOX / name).unlink(missing_ok=True)  # or it would be shared again at the next scan
    return f"removed the music {name}"


HANDLERS = {"scan": lambda link, job, cfg, progress: do_scan(link, job, cfg), "build": do_build,
            "analyse": do_analyse, "suggest": do_suggest, "answer": do_answer, "revise": do_revise, "storage": do_storage, "clear": do_clear,
            "archive": do_archive, "voice": do_voice,
            "publish": do_publish, "unpublish": do_unpublish, "remove": do_remove, "music": do_music, "review": do_review, "youtube": do_youtube, "art": do_art, "transcribe": do_transcribe, "move_files": do_move_files,
            "backup": do_backup, "make_short": do_make_short, "make_shorts": do_make_shorts, "yt_library": do_yt_library, "yt_video": do_yt_video, "translate": do_translate, "ideas": do_ideas, "purge": do_purge, "clip_purge": do_clip_purge,
            "voice_train": do_voice_train, "voice_stop": do_voice_stop, "voice_try": do_voice_try,
            "voice_delete": do_voice_delete,
            "captions": do_captions, "usage": do_usage,
            "voice_all": do_voice_all, "art_deliver": do_art_deliver, "yt_access": do_yt_access,
            "voice_setup": do_voice_setup}


BASE_HOME = HOME


def enter_tenant(base: Link, tenant: str) -> Link:
    """Work for one tenant: its view of the link, its working folder and clip library (tools/tenants.py), and where
    its big files are kept (Settings → Where big files are kept: online, or this laptop; tools/localfiles.py)."""
    import tenants
    global HOME, MUSIC
    HOME = tenants.home_for(BASE_HOME, tenant)
    MUSIC = HOME / "music"
    own_laptop = CONFIG_TENANT[0] == tenant  # a studio's own laptop: its clips are the laptop's whole library
    os.environ["MF_TENANT"] = "" if tenant == tenants.TENANT1 or own_laptop else tenant
    import youtube
    youtube.TOKENS = HOME / "youtube"  # this studio's own YouTube logins: never another studio's channels
    # which Google Cloud client: Merry Frames' own for tenant #1; for a studio its own client file (from Downloads, on
    # its own laptop only), else Merry Frames' while Merry Frames lets it (tools/ytaccess.py), else none
    if tenant == tenants.TENANT1:
        mine = youtube.HOME / "youtube-client.json"
        if not mine.exists():  # a new Merry Frames laptop: the client the others share (Merry Frames only can read it)
            try:
                import ytaccess
                shared = (base.read_json(ytaccess.SHARED, {}) or {}).get("client")
                if shared:
                    mine.parent.mkdir(parents=True, exist_ok=True)
                    mine.write_text(json.dumps(shared), encoding="utf-8")
            except Exception as e:
                log("could not fetch Merry Frames' Google Cloud client:", e)
        youtube.use_clients([mine], mine)
    else:
        import ytaccess
        mine = HOME / "youtube-client.json"
        youtube.use_clients([mine, HOME / ytaccess.GRANTED], mine if own_laptop else None)
    view = tenants.PrefixLink(base, tenant)
    try:
        settings = view.read_json("settings.json", {}) or {}
    except Exception:
        settings = {}
    files = settings.get("storage") or {}
    # a studio's own laptop looks for the studio's own clips folder (Settings → Clips folder); a portal laptop keeps
    # the shared Merry-Farms-Clips library (another studio's clips in _tenants/<id> inside it)
    if own_laptop and tenant != tenants.TENANT1:
        os.environ["MF_CLIPS_NAME"] = clips.clean_folder((settings.get("clips") or {}).get("folder", "")) or clips.OWN_DEFAULT
        os.environ["MF_OWN_LAPTOP"] = "1"
    else:
        os.environ.pop("MF_CLIPS_NAME", None)
        os.environ.pop("MF_OWN_LAPTOP", None)
    # an outside studio keeps its drafts on the laptop unless it chose otherwise (the free Supabase space is shared by
    # every studio); tenant #1 keeps them online unless it chose the laptop
    mode = files.get("files") or ("online" if tenant == tenants.TENANT1 else "laptop")
    if mode == "laptop" and hasattr(base, "_rows"):  # only when the shared link is Supabase
        import localfiles
        from common import FFMPEG
        return localfiles.LaptopFirst(view, BASE_HOME / "served", CONFIG_NAME[0], files.get("phone_copies", True), FFMPEG)
    return view


CONFIG_NAME = ["laptop"]  # this laptop's name, set when the worker starts
CONFIG_TENANT = [""]  # the studio this laptop belongs to ("" = a portal laptop)


def _plain(job: dict) -> dict:
    """The job as stored (without the worker's own note of which tenant it is for)."""
    job.pop("_tenant", None)
    return job


class Worker:
    def __init__(self, cfg: dict):
        self.cfg, self.name = cfg, cfg["name"]
        CONFIG_NAME[0] = cfg["name"]
        CONFIG_TENANT[0] = cfg.get("tenant", "")
        self.base = open_link(cfg)
        self.tenants = [cfg["tenant"]] if cfg.get("tenant") else ["merryframes"]  # a studio's own laptop: only that one
        self.link = enter_tenant(self.base, self.tenants[0])
        self.job: dict | None = None
        self.lock = threading.Lock()
        self.stop = threading.Event()

    def beat(self) -> None:
        with self.lock:
            j = self.job
            try:
                import youtube
                import tenants
                import ytaccess

                def client_of(t: str) -> dict:
                    if t == tenants.TENANT1:
                        return youtube.client_info(youtube.HOME / "youtube-client.json")
                    h = tenants.home_for(BASE_HOME, t)
                    return next((youtube.client_info(p) for p in (h / "youtube-client.json", h / ytaccess.GRANTED)
                                 if p.exists()), {})
                clients = {t: client_of(t) for t in self.tenants}
                import myvoice
                voice_ready = myvoice.installed()
                yt_of = {t: sorted(youtube.connected(tenants.home_for(BASE_HOME, t) / "youtube")) for t in self.tenants}
            except Exception:
                yt_of, clients, voice_ready = {}, {}, False
            import tenants
            for t in self.tenants:
                tl = tenants.PrefixLink(self.base, t)
                tl.heartbeat(self.name, state="busy" if j and j.get("_tenant") == t else "idle",
                             job=j["id"] if j and j.get("_tenant") == t else None, version=VERSION,
                             computer=platform.node(), claude=shutil.which("claude") is not None,
                             clips_folder=str(clips.clips_dir_for("" if t == CONFIG_TENANT[0] else t) or ""), inbox=str(clips.INBOX),
                             shared_library=clips.in_drive(clips._library()), clips_name=clips.folder_name(),
                             own_laptop=bool(CONFIG_TENANT[0]), youtube=yt_of.get(t, []),
                             youtube_client=bool(clients.get(t)), google_client_id=(clients.get(t) or {}).get("client_id", ""),
                             google_client_kind=(clients.get(t) or {}).get("kind", ""),
                             myvoice=voice_ready,
                             tenants=self.tenants if t == tenants.TENANT1 else [t],
                             files_port=getattr(self, "files_port", None), files_key=getattr(self, "files_key", None))
            if j:
                tenants.PrefixLink(self.base, j.get("_tenant", tenants.TENANT1)).update_job(
                    {k: v for k, v in j.items() if k != "_tenant"})

    def heartbeat_loop(self) -> None:
        while not self.stop.wait(HEARTBEAT):
            try:
                self.beat()
            except Exception as e:  # a sync hiccup must not stop the worker
                log("heartbeat failed:", e)

    def progress(self, msg: str, percent: int | None = None) -> None:
        """What the job is doing now; percent (0–100) when how far it is can be told (a build), shown as a bar."""
        with self.lock:
            if self.job:
                self.job["message"] = msg
                if percent is not None:
                    self.job["percent"] = max(0, min(100, int(percent)))
                self.link.update_job({k: v for k, v in self.job.items() if k != "_tenant"})
        log(" ", msg)

    def run_one(self) -> bool:
        """The oldest waiting job of any tenant this laptop works for."""
        import tenants
        try:
            self.tenants = tenants.served(self.base, self.cfg)
        except Exception as e:
            log("could not read the tenant list:", e)
        job = None
        for t in self.tenants:
            self.link = enter_tenant(self.base, t)
            import youtube
            # a laptop set up with the setup file leaves the project's jobs, and uploads when it has no channel
            # connected, to the project laptop (which says "not connected" itself if it has none either)
            skip = set() if PROJECT else set(PROJECT_JOBS) | (set() if youtube.connected() else set(YOUTUBE_JOBS))
            job = self.link.claim_next(self.name, skip)
            if job:
                job["_tenant"] = t
                break
        if not job:
            self.link = enter_tenant(self.base, self.tenants[0])
            return False
        with self.lock:
            self.job = job
        keep_awake(True)
        log(f"job {job['id']} ({job['type']}, episode {job['episode']})")
        try:
            handler = HANDLERS.get(job["type"])
            if not handler:
                raise RuntimeError(f"this worker (version {VERSION}) cannot do '{job['type']}' jobs yet")
            if job["_tenant"] != "merryframes":
                log(f"  for tenant {job['_tenant']}")
            why = in_bin(self.link, job) or waiting_for_review(self.link, job)
            if why:
                raise RuntimeError(why)
            sync_channels(self.link)
            work = {k: v for k, v in job.items() if k != "_tenant"}
            result = handler(self.link, work, self.cfg, self.progress)
            # what the handler added to the job (e.g. voice_file: the line voiced for "Hear it") is saved with it
            job.update({k: v for k, v in work.items() if k not in ("message", "state", "percent")})
            with self.lock:
                self.link.update_job(_plain(job), state="done", finished=now(), message=result)
            log("  done:", result)
        except Outcome as o:
            with self.lock:
                self.link.update_job(_plain(job), state=o.state, message=o.message, **o.fields)
            log(f"  {o.state}:", o.message)
        except Exception as e:
            with self.lock:
                self.link.update_job(_plain(job), state="failed", finished=now(), message=str(e))
            log("  failed:", e)
            log(traceback.format_exc())
        finally:
            keep_awake(False)
            with self.lock:
                self.job = None
        return True

    def portal_admin(self) -> bool:
        """Is this laptop signed in as a Merry Frames admin? (A laptop paired with a code has its own family login,
        which sees only Merry Frames' own files: it must not make the daily backup or usage, or they would miss the
        studios.) Asked once per run."""
        if getattr(self, "_admin", None) is None:
            try:
                raw = self.base._raw("POST", "/rest/v1/rpc/is_portal_admin", b"{}", {"content-type": "application/json"})
                self._admin = raw.strip() == b"true"
            except Exception:
                self._admin = not hasattr(self.base, "_raw")  # a folder link (tests, one laptop): no logins at all
        return self._admin

    def daily_backup(self) -> None:
        """One backup a day (whichever portal laptop is on first that day)."""
        if not self.portal_admin():
            return  # a paired Merry Frames laptop: the backup, usage and grants are an admin laptop's
        if getattr(self, "art_on", "") != now()[:10]:
            try:  # once a day (and whenever an admin gives or takes away art): the art library and what each studio has
                import artlib
                if PROJECT:
                    log(artlib.publish(self.base))
                    log(artlib.deliver(self.base))
                    log(artlib.share_own(self.base))
                self.art_on = now()[:10]
            except Exception as e:
                log("art library failed:", e)
        if PROJECT and getattr(self, "shared_client_on", "") != now()[:10]:
            try:  # once a day: Merry Frames' Google Cloud client to exactly the studios switched on (Tenants)
                import ytaccess
                log(ytaccess.deliver(self.base))
                self.shared_client_on = now()[:10]
            except Exception as e:
                log("sharing YouTube uploads failed:", e)
        try:
            last = (self.base.read_json("backups.json", {}) or {}).get("last", "")
            if last[:10] != now()[:10]:
                log(make_backup(self.base))
        except Exception as e:
            log("backup failed:", e)
        try:  # and how much of the free space each studio uses
            if ((self.base.read_json("usage.json", {}) or {}).get("at") or "")[:10] != now()[:10]:
                log(make_usage(self.base))
        except Exception as e:
            log("usage failed:", e)

    def scan(self) -> None:
        try:
            log("clip scan:", do_scan(self.link, None, self.cfg))
        except Exception as e:
            log("clip scan failed:", e)

    def run(self, forever: bool) -> None:
        try:
            sync_channels(self.link)
        except Exception as e:
            log("could not read the channel list:", e)
        try:
            import art
            if PROJECT and self.tenants[0] == "merryframes":  # the project laptop shares the portal's art
                art.gallery(self.link)  # the channels' art for the Art studio
        except Exception as e:
            log("could not share the art:", e)
        if forever:
            if running():
                log("another worker is already running here; this one stops")
                return
            (HOME / "worker.pid").write_text(str(os.getpid()))
        log(f"worker {VERSION} on '{self.name}', link: {self.cfg['link']}")
        if CONFIG_TENANT[0] and CONFIG_TENANT[0] != "merryframes":
            try:  # this studio's work is made here now: the portal's laptops leave it alone (tools/tenants.py served)
                import tenants
                tenants.PrefixLink(self.base, CONFIG_TENANT[0]).write_json(tenants.OWN_LAPTOP, {"laptop": self.name, "since": now()})
            except Exception as e:
                log("could not mark this studio's own laptop:", e)
        if forever:
            import localfiles
            self.files_key = localfiles.key(BASE_HOME)
            self.files_port = localfiles.PORT if localfiles.serve(BASE_HOME / "served", self.files_key) else None
        self.beat()
        threading.Thread(target=self.heartbeat_loop, daemon=True).start()
        last_scan = 0.0
        try:
            while True:
                if forever and time.time() - last_scan > SCAN_EVERY:
                    import tenants
                    for t in self.tenants:
                        self.link = enter_tenant(self.base, t)
                        try:
                            sync_channels(self.link)
                        except Exception as e:
                            log(f"[{t}] could not read the channel list:", e)
                        auto = (((self.link.read_json("settings.json", {}) or {}).get("clips") or {}).get("auto_scan"))
                        if auto is not False:  # on unless switched off; then only when asked (Check Drive, a scan job)
                            self.scan()
                        try:
                            do_storage(self.link, None, self.cfg)
                        except Exception as e:
                            log("storage report failed:", e)
                        try:
                            auto_publish(self.link, self.cfg)
                        except Exception as e:
                            log("automatic publishing check failed:", e)
                        try:
                            daily_library(self.link)
                        except Exception as e:
                            log("daily channel read failed:", e)
                        try:
                            empty_bin(self.link)
                            empty_clip_bin(self.link)
                        except Exception as e:
                            log("emptying the bin failed:", e)
                        try:
                            sync_voice(self.link, self.cfg)
                        except Exception as e:
                            log("my voice status failed:", e)
                    self.link = enter_tenant(self.base, self.tenants[0])
                    last_scan = time.time()
                    if CONFIG_TENANT[0] in ("", "merryframes"):  # any Merry Frames laptop; the first one on each day
                        self.daily_backup()
                    if not PROJECT:
                        self_update(self.base)  # a laptop set up with the setup file keeps itself up to date
                worked = self.run_one()
                if not forever and not worked:
                    break
                if not worked:  # idle: look again in a few seconds when something is queued, else at the heartbeat
                    quick = getattr(self.base, "has_queued", None)
                    for _ in range(HEARTBEAT // IDLE_LOOK):
                        time.sleep(IDLE_LOOK)
                        try:
                            if quick and quick():
                                break
                        except Exception:
                            pass
        except KeyboardInterrupt:
            log("stopped")
        finally:
            self.stop.set()
            import tenants
            for t in self.tenants:
                tenants.PrefixLink(self.base, t).heartbeat(self.name, state="off", job=None, version=VERSION)


def main() -> None:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("setup")
    s.add_argument("--name", default=platform.node())
    s.add_argument("--link", choices=["supabase", "folder"], default="supabase")
    s.add_argument("--link-folder", help="folder link: the folder both sides see (default: Merry-Farms-App next to the clips)")
    s.add_argument("--email", help="Supabase: the laptops' user (default merryfarms4u+worker@gmail.com)")
    s.add_argument("--tenant", help="a studio's own laptop: works only for this studio (its id, e.g. ravi-village-kitchen)")
    s.add_argument("--family-id", help="with --tenant: sign in with this Family ID instead of an email")
    s.add_argument("--clips-dir", help="a studio's own laptop: the clips folder (default: found by its name in Google Drive, else Videos/<name>)")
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
        import tenants
        if a.family_id and a.tenant:  # the hidden login of a Family ID (web/supabase/2026-11-17-sign-in.sql)
            email = f"{a.family_id.strip().lower()}.{a.tenant.strip().lower()}@family.merryframes.internal"
        else:
            email = a.email or DEFAULT_EMAIL
        password = os.environ.get("MF_WORKER_PASSWORD") or getpass.getpass(f"Password of {a.family_id or email} (not shown): ")
        test = SupabaseLink(DEFAULT_URL, DEFAULT_KEY, email, password)
        try:
            tenants.PrefixLink(test, a.tenant or tenants.TENANT1).heartbeat(a.name, state="off", job=None, version=VERSION)
        except Exception as e:
            sys.exit(f"Could not sign in to Supabase as {email}: {e}")
        HOME.mkdir(parents=True, exist_ok=True)
        cfg = {"name": a.name, "link": "supabase", "supabase_url": DEFAULT_URL, "supabase_key": DEFAULT_KEY,
               "email": email, "password": protect(password), **({"tenant": a.tenant} if a.tenant else {}),
               **({"clips_dir": a.clips_dir} if a.clips_dir else {})}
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
