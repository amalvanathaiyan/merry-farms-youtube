"""My voice: a voice model trained on your own recordings, so any voice-over (an app voice line, or a family member's
recording) comes out in your voice. RVC through Applio (MIT; resources/applio at tag 3.7.1, its own Python in
resources/rvc so the worker's Python is not touched). Pretrained base: Applio's HiFi-GAN 40k (MIT, trained on VCTK,
CC BY 4.0); speech features: ContentVec (MIT); pitch: FCPE (MIT, the weights bundled with torchfcpe). Nothing is paid
and nothing leaves the laptop. Applio's terms: only voices you own or have permission for, so the app asks first.

Training is slow on a laptop without a graphics card (about 30 minutes per round for 10 minutes of recordings), so it
runs as its own program at low priority: the worker keeps building videos meanwhile. The model is saved every few
rounds (it can be tried before training ends), and training continues where it stopped after the laptop was off.

Files, per studio (HOME = the worker's folder for that studio):
  HOME/myvoice/dataset/*.wav   the recordings, cleaned, 40 kHz mono
  HOME/myvoice/status.json     {state: preparing|training|done|failed|stopped, round, rounds, pid, message, ...}
  HOME/myvoice/model.pth|.index|model.json   the latest usable model
  HOME/myvoice/cache/          lines already turned into your voice
Applio keeps its own working files in resources/applio/logs/<name>.

    python myvoice.py train <home> <rounds> [fresh]   (started by the worker; not by hand)
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APPLIO = ROOT / "resources" / "applio"
VPY = ROOT / "resources" / "rvc" / "Scripts" / "python.exe"
RUNNER = Path(__file__).with_name("rvc_runner.py")
FFMPEG = ROOT / "resources" / "ffmpeg" / "ffmpeg.exe"
NEEDED = [APPLIO / "core.py", APPLIO / "rvc/models/pretraineds/hifi-gan/f0G40k.pth",
          APPLIO / "rvc/models/pretraineds/hifi-gan/f0D40k.pth", APPLIO / "rvc/models/embedders/contentvec/pytorch_model.bin",
          APPLIO / "rvc/models/predictors/fcpe.pt", VPY]
SAVE_EVERY = 5  # rounds between saved models
LOW = getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0) | getattr(subprocess, "CREATE_NO_WINDOW", 0)
MIN_MINUTES = 3  # fewer recordings than this make a poor model


def installed() -> bool:
    return all(p.exists() for p in NEEDED)


def folder(home: Path) -> Path:
    return home / "myvoice"


def name_for(home: Path) -> str:
    """Applio's model name: one per studio on this laptop."""
    return "mf-" + hashlib.sha1(str(home.resolve()).lower().encode()).hexdigest()[:8]


def read(path: Path, default=None):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def write(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, path)


def status(home: Path) -> dict:
    return read(folder(home) / "status.json", {}) or {}


def model(home: Path) -> dict | None:
    """The usable model ({pth, index, hz, rounds, ...}) or None."""
    f = folder(home)
    info = read(f / "model.json")
    if info and (f / "model.pth").exists():
        return {**info, "pth": str(f / "model.pth"), "index": str(f / "model.index") if (f / "model.index").exists() else ""}
    return None


def alive(pid: int | None) -> bool:
    if not pid:
        return False
    try:
        out = subprocess.run(["tasklist", "/FI", f"PID eq {pid}", "/NH"], capture_output=True, text=True,
                             creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).stdout
        return str(pid) in out
    except OSError:
        return False


def seconds_of(path: Path) -> float:
    out = subprocess.run([str(FFMPEG.with_name("ffprobe.exe")), "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", str(path)], capture_output=True, text=True,
                         creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).stdout.strip()
    try:
        return float(out)
    except ValueError:
        return 0.0


def prepare(recordings: list[Path], home: Path) -> float:
    """The recordings as Applio wants them: 40 kHz mono .wav, rumble and steady noise down, silences at the ends
    trimmed (pauses over 0.8 s shortened). Returns the minutes of voice."""
    ds = folder(home) / "dataset"
    if ds.exists():
        shutil.rmtree(ds)
    ds.mkdir(parents=True)
    total = 0.0
    for i, src in enumerate(sorted(recordings)):
        dst = ds / f"{i:03}.wav"
        subprocess.run([str(FFMPEG), "-y", "-loglevel", "error", "-i", str(src), "-ac", "1", "-ar", "40000", "-af",
                        "highpass=f=70,afftdn=nf=-30,silenceremove=start_periods=1:start_threshold=-45dB:"
                        "stop_periods=-1:stop_duration=0.8:stop_threshold=-45dB", str(dst)], check=True,
                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        total += seconds_of(dst)
    return total / 60


def start(home: Path, rounds: int, fresh: bool) -> int:
    """Start training as its own low-priority program; returns its process id."""
    f = folder(home)
    f.mkdir(parents=True, exist_ok=True)
    log = open(f / "train.log", "a", encoding="utf-8")
    p = subprocess.Popen([sys.executable, str(Path(__file__)), "train", str(home), str(rounds), *(["fresh"] if fresh else [])],
                         cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, creationflags=LOW)
    return p.pid


def stop(home: Path) -> bool:
    st = status(home)
    pid = st.get("pid")
    if pid and alive(pid):
        subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True,
                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    write(folder(home) / "status.json", {**st, "state": "stopped", "pid": None, "updated": now(),
                                         "message": "stopped: Train more continues where it stopped"})
    return True


def now() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def _applio(args: list[str], on_line=None) -> None:
    p = subprocess.Popen([str(VPY), "core.py", *args], cwd=APPLIO, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         text=True, encoding="utf-8", errors="replace", creationflags=LOW)
    tail = []
    for line in p.stdout:
        tail = (tail + [line.rstrip()])[-20:]
        if on_line:
            on_line(line)
    if p.wait() != 0:
        raise RuntimeError("\n".join(tail[-8:]))


def train(home: Path, rounds: int, fresh: bool) -> None:
    """The training program itself (runs on its own; see start)."""
    f = folder(home)
    name = name_for(home)
    logs = APPLIO / "logs" / name
    st = {**status(home), "state": "preparing", "pid": os.getpid(), "rounds": rounds, "updated": now(), "message": ""}
    st.setdefault("started", now())

    def save(**kw):
        st.update(kw, updated=now())
        write(f / "status.json", st)

    save()
    try:
        cores = str(max(1, (os.cpu_count() or 4) - 1))
        if fresh or not (logs / "extracted").exists():
            if logs.exists():
                shutil.rmtree(logs)
            save(message="getting the recordings ready")
            _applio(["preprocess", "--model-name", name, "--dataset-path", str(f / "dataset"), "--sample-rate", "40000",
                     "--cpu-cores", cores])
            save(message="learning the sounds of your voice")
            _applio(["extract", "--model-name", name, "--sample-rate", "40000", "--f0-method", "fcpe",
                     "--cpu-cores", cores, "--gpu", "-"])
            _applio(["index", "--model-name", name])
            hz = json.loads(subprocess.run([str(VPY), str(RUNNER), "pitch", str(f / "dataset")], capture_output=True,
                                           text=True, creationflags=LOW).stdout.strip().splitlines()[-1]).get("hz", 0)
            save(hz=hz, round=0)
        save(state="training", message="training")
        seen = set(p.name for p in logs.glob(f"{name}_*e_*s.pth"))

        def on_line(line: str):
            m = re.search(r"epoch=(\d+)", line)
            if m and int(m.group(1)) != st.get("round"):
                save(round=int(m.group(1)))
            for w in logs.glob(f"{name}_*e_*s.pth"):  # a model saved: usable at once
                if w.name not in seen:
                    seen.add(w.name)
                    publish(home, w, logs)

        _applio(["train", "--model-name", name, "--sample-rate", "40000", "--total-epoch", str(rounds),
                 "--save-every-epoch", str(SAVE_EVERY), "--save-only-latest", "--save-every-weights",
                 "--batch-size", "4", "--gpu", "-", "--pretrained", "--index-algorithm", "Auto"], on_line)
        last = sorted(logs.glob(f"{name}_*e_*s.pth"), key=lambda p: p.stat().st_mtime)
        if last:
            publish(home, last[-1], logs)
        save(state="done", round=rounds, pid=None, message="ready")
    except Exception as e:
        save(state="failed", pid=None, message=str(e)[-500:])


def publish(home: Path, weights: Path, logs: Path) -> None:
    """Make a saved model the one builds use."""
    f = folder(home)
    shutil.copyfile(weights, f / "model.pth.tmp")
    os.replace(f / "model.pth.tmp", f / "model.pth")
    idx = sorted(logs.glob("*.index"))
    if idx:
        shutil.copyfile(idx[-1], f / "model.index")
    m = re.search(r"_(\d+)e_", weights.name)
    st = status(home)
    old = read(f / "model.json", {}) or {}
    write(f / "model.json", {"trained": now(), "rounds": int(m.group(1)) if m else None, "hz": st.get("hz", old.get("hz", 0)),
                             "minutes": st.get("minutes", old.get("minutes")), "version": int(time.time())})
    shutil.rmtree(f / "cache", ignore_errors=True)  # lines made with the older model


def convert_many(home: Path, items: list[tuple[Path, Path]], progress=None, timeout: int = 1800) -> dict[str, str]:
    """Turn voice files into your voice (one program for all, so the model loads once). Returns {src: dst} of
    those that worked; already-converted files (same source, same model) are reused."""
    m = model(home)
    if not m or not items:
        return {}
    done, todo = {}, []
    for src, dst in items:
        if dst.exists():
            done[str(src)] = str(dst)
        else:
            dst.parent.mkdir(parents=True, exist_ok=True)
            todo.append({"src": str(src), "dst": str(dst)})
    if todo:
        job = folder(home) / "convert-job.json"
        write(job, {"model": m["pth"], "index": m["index"], "target_hz": m.get("hz") or 0, "items": todo})
        p = subprocess.Popen([str(VPY), str(RUNNER), "convert", str(job)], cwd=ROOT, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace",
                             creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        n = 0
        start_t = time.time()
        for line in p.stdout:
            if line.startswith("{"):
                try:
                    r = json.loads(line)
                except ValueError:
                    continue
                n += 1
                if r.get("done"):
                    src = next(t["src"] for t in todo if t["dst"] == r["done"])
                    done[src] = r["done"]
                if progress:
                    progress(f"your voice: {n} of {len(todo)} line(s)")
            if time.time() - start_t > timeout:
                p.kill()
                break
        p.wait()
    return done


def cached(home: Path, src: Path) -> Path:
    """Where the your-voice copy of a voice file is kept (same file + same model → same name)."""
    m = model(home) or {}
    h = hashlib.sha1(f"{m.get('version')}|".encode() + src.read_bytes()).hexdigest()[:16]  # by content: the same line in another video is reused
    return folder(home) / "cache" / f"mine-{h}.wav"


if __name__ == "__main__":
    if sys.argv[1] == "train":
        train(Path(sys.argv[2]), int(sys.argv[3]), len(sys.argv) > 4 and sys.argv[4] == "fresh")
