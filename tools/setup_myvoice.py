"""Set up My voice on this laptop (optional, about 3 GB): Applio 3.7.1 (MIT) in resources/applio, its own Python in
resources/rvc (PyTorch CPU and Applio's engine requirements without the graphics-card parts), and the model files it
needs. Only MIT / CC BY parts (tools/myvoice.py has the licences). Safe to run again: what is there is kept.

    resources\\python\\Scripts\\python tools\\setup_myvoice.py
"""
import os
import shutil
import subprocess
import sys
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / "resources"
APPLIO = RES / "applio"
RVC = RES / "rvc"
VPY = RVC / "Scripts" / "python.exe"
TAG = "3.7.1"  # released 26 Oct 2026; newer tags only after checking their licence and terms again
HF = "https://huggingface.co/IAHispano/Applio/resolve/main/Resources"
FILES = [("pretrained_v2/f0G40k.pth", "rvc/models/pretraineds/hifi-gan/f0G40k.pth"),
         ("pretrained_v2/f0D40k.pth", "rvc/models/pretraineds/hifi-gan/f0D40k.pth"),
         ("embedders/contentvec/pytorch_model.bin", "rvc/models/embedders/contentvec/pytorch_model.bin"),
         ("embedders/contentvec/config.json", "rvc/models/embedders/contentvec/config.json")]


def run(*cmd, **kw):
    print(">", " ".join(str(c) for c in cmd), flush=True)
    subprocess.run([str(c) for c in cmd], check=True, **kw)


def main() -> None:
    if not (APPLIO / "core.py").exists():
        run("git", "clone", "--depth", "1", "--branch", TAG, "https://github.com/IAHispano/Applio", APPLIO)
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
        with requests.get(f"{HF}/{remote}", stream=True, timeout=60) as r:
            r.raise_for_status()
            with open(str(dst) + ".part", "wb") as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
        os.replace(str(dst) + ".part", dst)
    fcpe = APPLIO / "rvc/models/predictors/fcpe.pt"  # FCPE's own MIT weights, bundled with torchfcpe
    fcpe.parent.mkdir(parents=True, exist_ok=True)
    if not fcpe.exists():
        shutil.copyfile(RVC / "Lib/site-packages/torchfcpe/assets/fcpe_c_v001.pt", fcpe)
    sys.path.insert(0, str(Path(__file__).parent))
    import myvoice
    print("My voice is ready" if myvoice.installed() else "something is missing: run this again")


if __name__ == "__main__":
    main()
