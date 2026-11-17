"""Daily backup of everything the app keeps in the link (Supabase's free plan keeps no backups of its own).

    make(link, folders)     a zip: every JSON row (edits, settings, plans, channels, reviews, tenants, audit …, all
                            studios) + files that cannot be made again (voices recorded in the app, the music
                            library, applications' and studios' small files); drafts, clip copies and finished videos
                            are left out (rebuilt from the clips, which live in Google Drive)
    prune(folder, keep)     keeps the newest `keep` backups
    restore(link, zip, …)   puts rows and files back; by default only what is missing, never overwriting

    PY tools/backup.py now                         one backup now (the worker also makes one every day)
    PY tools/backup.py restore <zip> [--overwrite] put a backup back
"""
from __future__ import annotations

import io
import json
import re
import sys
import time
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

KEEP_FILES = re.compile(r"(^|/)(episodes/[^/]+/rec/[^/]+|music/[^/]+)$")  # cannot be made again
MAX_FILE = 60 * 1024 * 1024


def rows(link) -> list[tuple[str, object]]:
    """Every (name, data) in the link."""
    if hasattr(link, "_rows"):
        return [(r["name"], r["data"]) for r in link._rows("*", "name,data")]
    root = Path(link.root)
    out = []
    for p in root.rglob("*.json"):
        try:
            out.append((p.relative_to(root).as_posix(), json.loads(p.read_text(encoding="utf-8"))))
        except Exception:
            continue
    for p in root.rglob("*"):
        if p.is_file() and p.suffix != ".json" and p.suffix != ".tmp":
            out.append((p.relative_to(root).as_posix(), {"file": True, "size": p.stat().st_size}))
    return out


def make(link, folders: list[Path], tmp: Path) -> dict:
    """One backup into every folder given (the first one is where it is made). Returns a summary."""
    stamp = time.strftime("%Y%m%d-%H%M")
    all_rows = rows(link)
    data = [(n, d) for n, d in all_rows if not (isinstance(d, dict) and d.get("file"))]
    files = [n for n, d in all_rows if isinstance(d, dict) and d.get("file") and not d.get("local")
             and KEEP_FILES.search(n) and int(d.get("size", 0)) <= MAX_FILE]
    folders[0].mkdir(parents=True, exist_ok=True)
    out = folders[0] / f"merry-frames-backup-{stamp}.zip"
    kept = 0
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("kv.json", json.dumps([{"name": n, "data": d} for n, d in data], ensure_ascii=False))
        for n in files:
            local = tmp / "backup-file"
            try:
                if link.get_file(n, local):
                    z.write(local, f"files/{n}")
                    kept += 1
            except Exception:
                continue
            finally:
                local.unlink(missing_ok=True)
        z.writestr("about.json", json.dumps({"made": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "rows": len(data),
                                             "files": kept}, indent=1))
    copies = [str(out)]
    for f in folders[1:]:
        try:
            f.mkdir(parents=True, exist_ok=True)
            (f / out.name).write_bytes(out.read_bytes())
            copies.append(str(f / out.name))
        except OSError:
            continue
    return {"file": out.name, "size": out.stat().st_size, "rows": len(data), "files": kept, "copies": copies}


def prune(folder: Path, keep: int = 14) -> None:
    for old in sorted(folder.glob("merry-frames-backup-*.zip"))[:-keep]:
        old.unlink(missing_ok=True)


def restore(link, zpath: Path, overwrite: bool = False, tmp: Path | None = None) -> dict:
    """Put a backup back: rows (JSON) and the files in it; by default only those missing now."""
    have = {n for n, _ in rows(link)} if not overwrite else set()
    put_rows = put_files = 0
    with zipfile.ZipFile(zpath) as z:
        for r in json.loads(z.read("kv.json")):
            if r["name"] in have:
                continue
            link.write_json(r["name"], r["data"])
            put_rows += 1
        for info in z.infolist():
            if not info.filename.startswith("files/") or info.is_dir():
                continue
            name = info.filename[len("files/"):]
            if name in have:
                continue
            local = (tmp or zpath.parent) / "restore-file"
            local.write_bytes(z.read(info))
            link.put_file(local, name)
            local.unlink(missing_ok=True)
            put_files += 1
    return {"rows": put_rows, "files": put_files}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    import worker
    base = worker.open_link(worker.load_config())
    if len(sys.argv) >= 2 and sys.argv[1] == "now":
        print(worker.make_backup(base))
    elif len(sys.argv) >= 3 and sys.argv[1] == "restore":
        print(restore(base, Path(sys.argv[2]), overwrite="--overwrite" in sys.argv, tmp=worker.BASE_HOME))
    else:
        print(__doc__)
