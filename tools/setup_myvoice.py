"""Set up My voice and cut-out thumbnails on this laptop (optional, about 3.5 GB): Applio 3.7.1 (MIT) in resources/applio, its own Python in
resources/rvc (PyTorch CPU and Applio's engine requirements without the graphics-card parts), and the model files it
needs. Only MIT / CC BY parts (tools/myvoice.py has the licences). Safe to run again: what is there is kept. Needs no
git (the pinned versions come as zips from GitHub), so it also runs on a laptop set up with the setup file: from the
app (My voice → Install on this laptop) or the setup file's "Also install My voice".

    resources\\python\\Scripts\\python tools\\setup_myvoice.py
"""
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / "resources"
APPLIO = RES / "applio"
RVC = RES / "rvc"
VPY = RVC / "Scripts" / "python.exe"
TAG = "3.7.1"  # released 26 Oct 2026; newer tags only after checking their licence and terms again
HF = "https://huggingface.co/IAHispano/Applio/resolve/main/Resources"
SAM_COMMIT = "2b90b9f5ceec907a1c18123530e92e794ad901a4"  # facebookresearch/sam2, 15 Dec 2024
SAM_URL = "https://dl.fbaipublicfiles.com/segment_anything_2/092824/sam2.1_hiera_tiny.pt"
FILES = [("pretrained_v2/f0G40k.pth", "rvc/models/pretraineds/hifi-gan/f0G40k.pth"),
         ("pretrained_v2/f0D40k.pth", "rvc/models/pretraineds/hifi-gan/f0D40k.pth"),
         ("embedders/contentvec/pytorch_model.bin", "rvc/models/embedders/contentvec/pytorch_model.bin"),
         ("embedders/contentvec/config.json", "rvc/models/embedders/contentvec/config.json")]


def download(url: str, dst: Path) -> None:
    """A file from the internet, whole or not at all (a .part file until it is complete)."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    part = Path(str(dst) + ".part")
    req = urllib.request.Request(url, headers={"user-agent": "merry-frames-setup"})
    with urllib.request.urlopen(req, timeout=60) as r, open(part, "wb") as f:
        shutil.copyfileobj(r, f, 1 << 20)
    os.replace(part, dst)


def github_zip(repo: str, ref: str, dest: Path) -> None:
    """A pinned version of a GitHub project into dest (no git needed): its zip, unpacked, the top folder dropped."""
    print(f"downloading {repo} {ref[:12]}", flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        z = Path(tmp) / "src.zip"
        path = f"refs/tags/{ref}" if "." in ref else ref  # a version tag ("3.7.1") or a commit
        download(f"https://github.com/{repo}/archive/{path}.zip", z)
        with zipfile.ZipFile(z) as zf:
            zf.extractall(tmp)
        top = next(p for p in Path(tmp).iterdir() if p.is_dir())
        if dest.exists():
            shutil.rmtree(dest)
        shutil.move(str(top), str(dest))


def run(*cmd, **kw):
    print(">", " ".join(str(c) for c in cmd), flush=True)
    subprocess.run([str(c) for c in cmd], check=True, **kw)


def main() -> None:
    if not (APPLIO / "core.py").exists():
        github_zip("IAHispano/Applio", TAG, APPLIO)
    if not VPY.exists():
        base = Path(getattr(sys, "_base_executable", sys.executable))
        run(base.with_name("python.exe") if base.name.lower() == "pythonw.exe" else base, "-m", "venv", RVC)
        run(VPY, "-m", "pip", "install", "--upgrade", "pip")
    run(VPY, "-m", "pip", "install", "torch==2.11.0", "torchaudio==2.11.0", "--index-url", "https://download.pytorch.org/whl/cpu")
    req = [l for l in (APPLIO / "requirements-engine.txt").read_text(encoding="utf-8").splitlines()
           if l.strip() and not l.startswith(("#", "torch==", "torchaudio==", "nvidia-", "onnxruntime"))]
    (RVC / "req.txt").write_text("\n".join(req + ["onnxruntime==1.22.1"]) + "\n", encoding="utf-8")
    run(VPY, "-m", "pip", "install", "-r", RVC / "req.txt")
    for remote, local in FILES:
        dst = APPLIO / local
        if dst.exists() and dst.stat().st_size:
            continue
        dst.parent.mkdir(parents=True, exist_ok=True)
        print("downloading", remote, flush=True)
        download(f"{HF}/{remote}", dst)
    fcpe = APPLIO / "rvc/models/predictors/fcpe.pt"  # FCPE's own MIT weights, bundled with torchfcpe
    fcpe.parent.mkdir(parents=True, exist_ok=True)
    if not fcpe.exists():
        shutil.copyfile(RVC / "Lib/site-packages/torchfcpe/assets/fcpe_c_v001.pt", fcpe)
    sam = RES / "sam2"  # cut-out thumbnails: SAM 2 (code and checkpoints Apache 2.0), pinned, in the same Python
    if not (sam / "sam2").exists():
        github_zip("facebookresearch/sam2", SAM_COMMIT, sam)
    run(VPY, "-m", "pip", "install", "torchvision==0.26.0", "--index-url", "https://download.pytorch.org/whl/cpu")
    run(VPY, "-m", "pip", "install", "hydra-core==1.3.2", "iopath==0.1.10")
    ckpt = sam / "checkpoints" / "sam2.1_hiera_tiny.pt"
    if not ckpt.exists():
        print("downloading sam2.1_hiera_tiny.pt", flush=True)
        download(SAM_URL, ckpt)
    sys.path.insert(0, str(Path(__file__).parent))
    import myvoice
    print("My voice is ready" if myvoice.installed() else "something is missing: run this again")
    print("Cut-out thumbnails are ready" if ckpt.exists() else "SAM 2 is missing: run this again")


if __name__ == "__main__":
    main()
