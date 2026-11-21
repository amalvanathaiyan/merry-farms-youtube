"""Cut-out thumbnails with SAM 2 (Meta's Segment Anything 2; code and model checkpoints Apache 2.0, free for any
use). Runs inside the voice Python (resources/rvc: PyTorch CPU), with SAM 2's code in resources/sam2 (pinned commit
2b90b9f) and the tiny model resources/sam2/checkpoints/sam2.1_hiera_tiny.pt; the worker and make_video start it as
a separate program (tools/make_video.py cut_subject).

    sam_runner.py cut <job.json>   job: {"items": [{"frame": png, "x": 0..1, "y": 0..1, "out": png}]}

x, y: where the person tapped the subject, as shares of the picture's width and height. Each item prints one JSON
line ({"done": out, "share": …} or {"failed": out, "error": …}); out is the frame, transparent outside the subject."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SAM = ROOT / "resources" / "sam2"
CKPT = SAM / "checkpoints" / "sam2.1_hiera_tiny.pt"


def main(job: dict) -> None:
    sys.path.insert(0, str(SAM))
    import numpy as np
    import torch
    from PIL import Image, ImageFilter
    from sam2.build_sam import build_sam2
    from sam2.sam2_image_predictor import SAM2ImagePredictor

    torch.set_num_threads(max(1, (torch.get_num_threads() or 4)))
    model = build_sam2("configs/sam2.1/sam2.1_hiera_t.yaml", str(CKPT), device="cpu")
    predictor = SAM2ImagePredictor(model)
    for item in job["items"]:
        try:
            img = Image.open(item["frame"]).convert("RGB")
            w, h = img.size
            px = np.array([[float(item["x"]) * w, float(item["y"]) * h]])
            with torch.inference_mode():
                predictor.set_image(np.array(img))
                masks, scores, _ = predictor.predict(point_coords=px, point_labels=np.array([1]), multimask_output=True)
            # of SAM's three guesses (part, whole, whole with surroundings), the best-scored one that is a sensible
            # size for a thumbnail subject (not a speck, not most of the picture)
            order = np.argsort(-scores)
            pick = None
            for i in order:
                share = float(masks[i].mean())
                if 0.0008 <= share <= 0.6:  # a single chick far from the camera is tiny
                    pick = i
                    break
            if pick is None:
                raise RuntimeError("nothing sensible found at that point")
            m = (masks[pick] > 0).astype(np.uint8) * 255
            alpha = Image.fromarray(m, "L").filter(ImageFilter.GaussianBlur(1.0))
            out = img.copy()
            out.putalpha(alpha)
            box = alpha.getbbox()
            if item.get("crop") and box:  # just the subject, with a little room around it
                mx, my = round((box[2] - box[0]) * 0.06) + 4, round((box[3] - box[1]) * 0.06) + 4
                box = (max(0, box[0] - mx), max(0, box[1] - my), min(w, box[2] + mx), min(h, box[3] + my))
                out = out.crop(box)
            Path(item["out"]).parent.mkdir(parents=True, exist_ok=True)
            out.save(item["out"])
            print(json.dumps({"done": item["out"], "share": round(float(masks[pick].mean()), 4), "size": list(out.size),
                              "score": round(float(scores[pick]), 3)}), flush=True)
        except Exception as e:  # one bad frame does not stop the others
            print(json.dumps({"failed": item["out"], "error": str(e)[:300]}), flush=True)


if __name__ == "__main__":
    if sys.argv[1] == "cut":
        main(json.loads(Path(sys.argv[2]).read_text(encoding="utf-8")))
