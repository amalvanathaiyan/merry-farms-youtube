"""Pack the laptop worker for a studio's own laptop: web/worker/worker.zip, which the app hands to signed-in people
(web/src/app/api/worker/code/route.ts) and web/public/worker/install.ps1 unpacks. Run after every worker change, in
the same commit:

    resources/python/Scripts/python tools/pack_worker.py

Holds the tools (Python, the setup script), the shared fonts and an empty channel list (a studio's channels come from
the app). Not the portal's own channel art, resources/ (the setup script downloads those) or anything secret.
"""
import io
import json
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "worker" / "worker.zip"
VERSION_FILE = ROOT / "web" / "public" / "worker" / "version.txt"
SKIP = {"build_njn_brand.py", "build_ss_brand.py", "pack_worker.py"}  # the portal's own art; this packer


def version() -> str:
    m = re.search(r'^VERSION = "([^"]+)"', (ROOT / "tools" / "worker.py").read_text(encoding="utf-8"), re.M)
    return m.group(1) if m else "?"


def main() -> None:
    files: list[tuple[Path, str]] = []
    for f in sorted((ROOT / "tools").iterdir()):
        if f.is_file() and f.suffix in {".py", ".ps1", ".cjs", ".txt"} and f.name not in SKIP:
            files.append((f, f"tools/{f.name}"))
    for f in sorted((ROOT / "shared").rglob("*")):
        if f.is_file():
            files.append((f, f.relative_to(ROOT).as_posix()))
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for f, name in files:
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))  # fixed dates: the same tools give the same zip
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, f.read_bytes())
        z.writestr(zipfile.ZipInfo("channels.json", (2026, 1, 1, 0, 0, 0)), json.dumps({"channels": []}, indent=1))
        z.writestr(zipfile.ZipInfo("worker-version.txt", (2026, 1, 1, 0, 0, 0)), version())
    OUT.parent.mkdir(parents=True, exist_ok=True)
    # the version the laptops check for self-updating (public: only a number; the code itself needs a sign-in)
    VERSION_FILE.parent.mkdir(parents=True, exist_ok=True)
    VERSION_FILE.write_text(version(), encoding="ascii")
    if OUT.exists() and OUT.read_bytes() == buf.getvalue():
        print(f"{OUT} already up to date (worker {version()})")
        return
    OUT.write_bytes(buf.getvalue())
    print(f"{OUT}: worker {version()}, {len(files) + 2} files, {len(buf.getvalue()) // 1000} KB")


if __name__ == "__main__":
    main()
