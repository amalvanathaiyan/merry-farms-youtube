"""My voice: voice models trained on recordings of the studio's people, so any voice-over (an app voice line, or a
family member's recording) comes out in the chosen person's voice. Several voices per studio, each with its own
recordings, consent, training and model; one trains at a time on a laptop. RVC through Applio (MIT;
resources/applio at tag 3.7.1, its own Python in resources/rvc so the worker's Python is not touched). Pretrained
base: Applio's HiFi-GAN 40k (MIT, trained on VCTK, CC BY 4.0); speech features: ContentVec (MIT); pitch: FCPE (MIT,
the weights bundled with torchfcpe). Nothing is paid; the trained model goes only to the studio's own Google Drive
(Merry-Frames-Voices, so its other laptops have it), never online. Applio's terms: only voices you
own or have permission for, so the app asks for each voice.

Training is slow on a laptop without a graphics card (about 30 minutes per round for 10 minutes of recordings), so it
runs as its own program at low priority: the worker keeps building videos meanwhile. The model is saved every few
rounds (it can be tried before training ends), and training continues where it stopped after the laptop was off.

Voices: "main" (the first one, kept where the single voice always was) and others by id. Files per voice
(HOME = the worker's folder for that studio; folder() below):
  <folder>/dataset/*.wav   the recordings, cleaned, 40 kHz mono
  <folder>/status.json     {state: waiting|starting|preparing|training|done|failed|stopped, round, rounds, pid, ...}
  <folder>/model.pth|.index|model.json   the latest usable model
  <folder>/cache/          lines already turned into this voice
In the link: link_prefix(); Applio keeps its working files in resources/applio/logs/<name_for()>.

    python myvoice.py train <home> <voice> <rounds> [fresh]   (started by the worker; not by hand)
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
NOWIN = getattr(subprocess, "CREATE_NO_WINDOW", 0)
MIN_MINUTES = 3  # fewer recordings than this make a poor model
MAIN = "main"
BUSY = ("starting", "preparing", "training")
VOICE_ID = re.compile(r"^[a-z0-9-]{1,40}$")


def installed() -> bool:
    return all(p.exists() for p in NEEDED)


def check(voice: str) -> str:
    voice = voice or MAIN
    if not VOICE_ID.match(voice):
        raise ValueError(f"not a voice id: {voice!r}")
    return voice


def folder(home: Path, voice: str = MAIN) -> Path:
    voice = check(voice)
    return home / "myvoice" if voice == MAIN else home / "myvoice" / "v" / voice


def link_prefix(voice: str = MAIN) -> str:
    """Where a voice's recordings and status are in the link (web/src/lib/voices.ts)."""
    voice = check(voice)
    return "myvoice/" if voice == MAIN else f"myvoice/v/{voice}/"


def name_for(home: Path, voice: str = MAIN) -> str:
    """Applio's model name: one per voice per studio on this laptop."""
    voice = check(voice)
    base = "mf-" + hashlib.sha1(str(home.resolve()).lower().encode()).hexdigest()[:8]
    return base if voice == MAIN else f"{base}-{voice}"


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


def status(home: Path, voice: str = MAIN) -> dict:
    return read(folder(home, voice) / "status.json", {}) or {}


def set_status(home: Path, voice: str, st: dict) -> None:
    write(folder(home, voice) / "status.json", st)


MODEL_FILES = ("model.pth", "model.index", "model.json")  # model.json last: it says the others are complete


def studio_of(home: Path) -> str:
    """The studio a worker folder belongs to (<base>/tenants/<id>, else Merry Frames)."""
    return home.name if home.parent.name == "tenants" else "merryframes"


def drive_folder(home: Path, voice: str = MAIN) -> Path | None:
    """Where this voice's model is kept in Google Drive (next to the studio's clips folder in My Drive:
    Merry-Frames-Voices/<studio>/<voice>), so every laptop of the studio has it; None without Google Drive."""
    try:
        import clips
        lib = clips._library()
        if not clips.in_drive(lib):
            return None
        return lib.parent / "Merry-Frames-Voices" / studio_of(home) / check(voice)
    except Exception:
        return None


def push_model(home: Path, voice: str = MAIN) -> bool:
    """Copy this laptop's model to Google Drive (after each save while training)."""
    d, f = drive_folder(home, voice), folder(home, voice)
    if d is None or not (f / "model.json").exists():
        return False
    d.mkdir(parents=True, exist_ok=True)
    for name in MODEL_FILES:
        if (f / name).exists():
            shutil.copyfile(f / name, d / (name + ".tmp"))
            os.replace(d / (name + ".tmp"), d / name)
    return True


def pull_model(home: Path, voice: str = MAIN) -> bool:
    """Take a newer model from Google Drive (trained on another laptop of the studio)."""
    d, f = drive_folder(home, voice), folder(home, voice)
    if d is None:
        return False
    theirs = read(d / "model.json")
    mine = read(f / "model.json") or {}
    if not theirs or not (d / "model.pth").exists() or (theirs.get("version") or 0) <= (mine.get("version") or 0):
        return False
    f.mkdir(parents=True, exist_ok=True)
    for name in MODEL_FILES:
        if (d / name).exists():
            shutil.copyfile(d / name, f / (name + ".tmp"))
            os.replace(f / (name + ".tmp"), f / name)
    shutil.rmtree(f / "cache", ignore_errors=True)
    return True


def model(home: Path, voice: str = MAIN) -> dict | None:
    """The usable model ({pth, index, hz, rounds, ...}) or None (a newer one from Google Drive is taken first)."""
    try:
        if not pull_model(home, voice):
            d = drive_folder(home, voice)  # a voice trained before models went to Drive: put it there once
            if d is not None and not (d / "model.json").exists():
                push_model(home, voice)
    except OSError:
        pass
    f = folder(home, voice)
    info = read(f / "model.json")
    if info and (f / "model.pth").exists():
        return {**info, "pth": str(f / "model.pth"), "index": str(f / "model.index") if (f / "model.index").exists() else ""}
    return None


def local_voices(home: Path) -> list[str]:
    """The voices with files on this laptop."""
    out = [MAIN] if (home / "myvoice").exists() else []
    v = home / "myvoice" / "v"
    return out + (sorted(p.name for p in v.iterdir() if p.is_dir() and VOICE_ID.match(p.name)) if v.exists() else [])


def alive(pid: int | None) -> bool:
    if not pid:
        return False
    try:
        out = subprocess.run(["tasklist", "/FI", f"PID eq {pid}", "/NH"], capture_output=True, text=True,
                             creationflags=NOWIN).stdout
        return str(pid) in out
    except OSError:
        return False


def training_now(home: Path) -> str | None:
    """The voice whose training program is running on this laptop, if any (one at a time: it uses every core)."""
    for v in local_voices(home):
        st = status(home, v)
        if st.get("state") in BUSY and alive(st.get("pid")):
            return v
    return None


def seconds_of(path: Path) -> float:
    out = subprocess.run([str(FFMPEG.with_name("ffprobe.exe")), "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", str(path)], capture_output=True, text=True, creationflags=NOWIN).stdout.strip()
    try:
        return float(out)
    except ValueError:
        return 0.0


SILENT_DB = -50.0  # a take whose loudest moment is below this has no voice in it (a muted or blocked microphone)


def loudest(path: Path) -> float:
    """The loudest moment of a recording in dB (-91 for pure silence)."""
    out = subprocess.run([str(FFMPEG), "-hide_banner", "-i", str(path), "-af", "volumedetect", "-vn", "-f", "null", "-"],
                         capture_output=True, text=True, creationflags=NOWIN).stderr
    m = re.search(r"max_volume:\s*(-?[\d.]+|-inf) dB", out)
    return -91.0 if not m or m.group(1) == "-inf" else float(m.group(1))


def silent(recordings: list[Path]) -> list[Path]:
    """The recordings with no voice in them."""
    return [r for r in recordings if loudest(r) < SILENT_DB]


def prepare(recordings: list[Path], home: Path, voice: str = MAIN) -> float:
    """The recordings as Applio wants them: 40 kHz mono .wav, rumble and steady noise down, silences at the ends
    trimmed (pauses over 0.8 s shortened). Returns the minutes of voice."""
    ds = folder(home, voice) / "dataset"
    if ds.exists():
        shutil.rmtree(ds)
    ds.mkdir(parents=True)
    total = 0.0
    for i, src in enumerate(sorted(recordings)):
        dst = ds / f"{i:03}.wav"
        subprocess.run([str(FFMPEG), "-y", "-loglevel", "error", "-i", str(src), "-ac", "1", "-ar", "40000", "-af",
                        "highpass=f=70,afftdn=nf=-30,silenceremove=start_periods=1:start_threshold=-45dB:"
                        "stop_periods=-1:stop_duration=0.8:stop_threshold=-45dB", str(dst)], check=True, creationflags=NOWIN)
        total += seconds_of(dst)
    return total / 60


def start(home: Path, voice: str, rounds: int, fresh: bool) -> int:
    """Start training as its own low-priority program; returns its process id."""
    f = folder(home, voice)
    f.mkdir(parents=True, exist_ok=True)
    log = open(f / "train.log", "a", encoding="utf-8")
    p = subprocess.Popen([sys.executable, str(Path(__file__)), "train", str(home), check(voice), str(rounds),
                          *(["fresh"] if fresh else [])], cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, creationflags=LOW)
    return p.pid


def kill(home: Path, voice: str) -> None:
    pid = status(home, voice).get("pid")
    if pid and alive(pid):
        subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True, creationflags=NOWIN)


def stop(home: Path, voice: str = MAIN) -> bool:
    kill(home, voice)
    st = status(home, voice)
    set_status(home, voice, {**st, "state": "stopped", "pid": None, "updated": now(),
                             "message": "stopped: Train more continues where it stopped"})
    return True


def remove(home: Path, voice: str) -> None:
    """Delete a voice from this laptop: its training, recordings, model and Applio's working files."""
    kill(home, voice)
    f = folder(home, voice)
    if voice == MAIN:  # the other voices live inside its folder (myvoice/v/…): keep them
        for p in f.iterdir() if f.exists() else []:
            if p.name != "v":
                shutil.rmtree(p, ignore_errors=True) if p.is_dir() else p.unlink(missing_ok=True)
    else:
        shutil.rmtree(f, ignore_errors=True)
    shutil.rmtree(APPLIO / "logs" / name_for(home, voice), ignore_errors=True)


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


def train(home: Path, voice: str, rounds: int, fresh: bool) -> None:
    """The training program itself (runs on its own; see start)."""
    f = folder(home, voice)
    name = name_for(home, voice)
    logs = APPLIO / "logs" / name
    st = {**status(home, voice), "state": "preparing", "pid": os.getpid(), "rounds": rounds, "updated": now(), "message": ""}
    st.setdefault("started", now())

    def save(**kw):
        st.update(kw, updated=now())
        set_status(home, voice, st)

    save()
    try:
        cores = str(max(1, (os.cpu_count() or 4) - 1))
        if fresh or not (logs / "extracted").exists():
            if logs.exists():
                shutil.rmtree(logs)
            save(message="getting the recordings ready")
            _applio(["preprocess", "--model-name", name, "--dataset-path", str(f / "dataset"), "--sample-rate", "40000",
                     "--cpu-cores", cores])
            save(message="learning the sounds of the voice")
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
                    publish(home, voice, w, logs)

        _applio(["train", "--model-name", name, "--sample-rate", "40000", "--total-epoch", str(rounds),
                 "--save-every-epoch", str(SAVE_EVERY), "--save-only-latest", "--save-every-weights",
                 "--batch-size", "4", "--gpu", "-", "--pretrained", "--index-algorithm", "Auto"], on_line)
        last = sorted(logs.glob(f"{name}_*e_*s.pth"), key=lambda p: p.stat().st_mtime)
        if last:
            publish(home, voice, last[-1], logs)
        save(state="done", round=rounds, pid=None, message="ready")
    except Exception as e:
        save(state="failed", pid=None, message=str(e)[-500:])


def publish(home: Path, voice: str, weights: Path, logs: Path) -> None:
    """Make a saved model the one builds use."""
    f = folder(home, voice)
    shutil.copyfile(weights, f / "model.pth.tmp")
    os.replace(f / "model.pth.tmp", f / "model.pth")
    idx = sorted(logs.glob("*.index"))
    if idx:
        shutil.copyfile(idx[-1], f / "model.index")
    m = re.search(r"_(\d+)e_", weights.name)
    st = status(home, voice)
    old = read(f / "model.json", {}) or {}
    write(f / "model.json", {"trained": now(), "rounds": int(m.group(1)) if m else None, "hz": st.get("hz", old.get("hz", 0)),
                             "minutes": st.get("minutes", old.get("minutes")), "version": int(time.time())})
    shutil.rmtree(f / "cache", ignore_errors=True)  # lines made with the older model
    try:  # and to Google Drive, for the studio's other laptops
        push_model(home, voice)
    except OSError:
        pass


def convert_many(home: Path, voice: str, items: list[tuple[Path, Path]], progress=None, timeout: int = 1800) -> dict[str, str]:
    """Turn voice files into this voice (one program for all, so the model loads once). Returns {src: dst} of
    those that worked; already-converted files (same source, same model) are reused."""
    m = model(home, voice)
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
        job = folder(home, voice) / "convert-job.json"
        write(job, {"model": m["pth"], "index": m["index"], "target_hz": m.get("hz") or 0, "items": todo})
        p = subprocess.Popen([str(VPY), str(RUNNER), "convert", str(job)], cwd=ROOT, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", creationflags=NOWIN)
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
                    progress(f"the trained voice: {n} of {len(todo)} line(s)")
            if time.time() - start_t > timeout:
                p.kill()
                break
        p.wait()
    return done


def cached(home: Path, voice: str, src: Path) -> Path:
    """Where the trained-voice copy of a voice file is kept (same content + same model → same name)."""
    m = model(home, voice) or {}
    if re.fullmatch(r"voice-[0-9a-f]{12}\.mp3", src.name):  # an app voice line: named by voice|speed|text (make_video
        key = src.name.encode()                            # voice_line), while its bytes differ each time it is made
    else:
        key = src.read_bytes()  # a recording: by content
    h = hashlib.sha1(f"{m.get('version')}|".encode() + key).hexdigest()[:16]  # the same line in another video is reused
    return folder(home, voice) / "cache" / f"mine-{h}.wav"


if __name__ == "__main__":
    if sys.argv[1] == "train":
        train(Path(sys.argv[2]), sys.argv[3], int(sys.argv[4]), len(sys.argv) > 5 and sys.argv[5] == "fresh")
