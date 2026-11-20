"""Runs inside the voice Python (resources/rvc, with Applio in resources/applio; see tools/myvoice.py), never in the
worker's own Python: the worker starts it as a separate program.

    rvc_runner.py convert <job.json>   job: {"model", "index", "target_hz", "items": [{"src", "dst"}]}
    rvc_runner.py pitch <folder>       the middle pitch (Hz) of the voice in the .wav files of a folder

Each converted line is printed as one JSON line ({"done": dst} or {"failed": dst, "error": ...}), so the worker can
show progress. The model is loaded once for all the lines of a video.

The pitch is moved to the trained voice's own pitch: a line spoken by a higher or lower voice (an app voice, a
family member) comes out at your pitch, not theirs."""
import json
import math
import os
import sys
from pathlib import Path

APPLIO = Path(__file__).resolve().parents[1] / "resources" / "applio"


def middle_pitch(paths: list[Path]) -> float:
    """The median pitch (Hz) of the voiced parts, measured with FCPE (MIT, bundled with torchfcpe)."""
    import librosa
    import numpy as np
    import torch
    from torchfcpe import spawn_bundled_infer_model
    model = spawn_bundled_infer_model(device="cpu")
    found = []
    for p in paths:
        audio, _ = librosa.load(str(p), sr=16000, mono=True)
        if len(audio) < 1600:
            continue
        x = torch.from_numpy(audio).float().unsqueeze(0).unsqueeze(-1)
        f0 = model.infer(x, sr=16000, decoder_mode="local_argmax", threshold=0.006).squeeze().numpy()
        found.append(f0[f0 > 50])
    allf = np.concatenate(found) if found else np.array([])
    return float(np.median(allf)) if len(allf) else 0.0


def convert(job: dict) -> None:
    os.chdir(APPLIO)  # Applio finds its models relative to its folder
    sys.path.insert(0, str(APPLIO))
    from rvc.infer.infer import VoiceConverter
    vc = VoiceConverter()
    target = float(job.get("target_hz") or 0)
    for item in job["items"]:
        src, dst = item["src"], item["dst"]
        try:
            shift = 0
            if target:
                here = middle_pitch([Path(src)])
                if here:
                    shift = max(-14, min(14, round(12 * math.log2(target / here))))
            vc.convert_audio(audio_input_path=src, audio_output_path=dst, model_path=job["model"],
                             index_path=job.get("index") or "", pitch=shift, f0_method="fcpe",
                             index_rate=float(job.get("index_rate", 0.5)), protect=0.33, volume_envelope=1.0,
                             embedder_model="contentvec", export_format="WAV")
            if not Path(dst).exists():
                raise RuntimeError("no file was made")
            print(json.dumps({"done": dst, "shift": shift}), flush=True)
        except Exception as e:  # one bad line does not stop the others
            print(json.dumps({"failed": dst, "error": str(e)[:300]}), flush=True)


if __name__ == "__main__":
    what = sys.argv[1]
    if what == "convert":
        convert(json.loads(Path(sys.argv[2]).read_text(encoding="utf-8")))
    elif what == "pitch":
        print(json.dumps({"hz": middle_pitch(sorted(Path(sys.argv[2]).glob("*.wav")))}))
    else:
        raise SystemExit(f"unknown command {what}")
