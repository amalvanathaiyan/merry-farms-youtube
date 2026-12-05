"""Big files kept on the laptop instead of Supabase (a studio's choice: Settings → Where big files are kept).

    online (default)  every file goes to Supabase, as before
    laptop            the editor's small clip copies (proxies/…) and the drafts (episodes/*/out/*.mp4) stay on this
                      laptop; Supabase only gets a note that the file exists ({"file": true, "local": true, …}) and,
                      unless switched off, a small 360p copy of each draft so phones can still watch it

The app opened on this same laptop reads the laptop's files straight from the worker: a small file server that
answers only on this computer (127.0.0.1), only with this laptop's key, and supports seeking in videos (ranges).
Browsers let an https page talk to the computer's own address, so this works with the online app too. Phones cannot
reach it (a phone is not "this computer"), so they get the small copies through Supabase.
"""
from __future__ import annotations

import http.server
import json
import mimetypes
import re
import secrets
import shutil
import subprocess
import threading
import urllib.parse
from pathlib import Path

from link import Link

PORT = 7801
BIG = re.compile(r"(^|/)(proxies/.+|episodes/[^/]+/out/[^/]+\.mp4)$")
PROXY = re.compile(r"(^|/)proxies/.+$")  # the editor's small clip copies: online too while phones get copies


def kept_here(name: str, phone_copies: bool) -> bool:
    """Whether a file stays on the laptop only: a draft always; a clip copy only when phones get no copies (they are
    already small, 360p, and a phone needs them to edit)."""
    return bool(BIG.search(name)) and not (phone_copies and PROXY.search(name))


class LaptopFirst(Link):
    """A link that keeps big files on this laptop when the studio chose so; everything else passes through."""

    def __init__(self, base: Link, served: Path, laptop: str, phone_copies: bool, ffmpeg: str):
        self.base, self.served, self.laptop, self.phone_copies, self.ffmpeg = base, served, laptop, phone_copies, ffmpeg

    def __getattr__(self, attr):
        return getattr(self.base, attr)

    def _full(self, name: str) -> str:
        return getattr(self.base, "pre", "") + name

    def read_json(self, name, default=None):
        return self.base.read_json(name, default)

    def write_json(self, name, data):
        self.base.write_json(name, data)

    def list(self, prefix):
        return self.base.list(prefix)

    def delete(self, name):
        (self.served / self._full(name)).unlink(missing_ok=True)
        self.base.delete(name)

    def jobs(self):
        return self.base.jobs()

    def put_file(self, local, name):
        if not kept_here(name, self.phone_copies):
            return self.base.put_file(local, name)
        kept = self.served / self._full(name)
        kept.parent.mkdir(parents=True, exist_ok=True)
        if Path(local).resolve() != kept.resolve():
            shutil.copyfile(local, kept)
        note = {"file": True, "size": kept.stat().st_size, "local": True, "laptop": self.laptop}
        if self.phone_copies and name.endswith("-preview.mp4"):
            small = kept.with_name(kept.stem + ".phone.mp4")
            subprocess.run([self.ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(kept), "-vf",
                            "scale='if(gt(iw,ih),-2,360)':'if(gt(iw,ih),360,-2)'", "-c:v", "libx264", "-preset", "veryfast",
                            "-crf", "30", "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", str(small)], check=True)
            self.base.put_file(small, name)  # the phone's copy goes online under the same name
            note.update(phone=True, phone_size=small.stat().st_size)
            small.unlink(missing_ok=True)
        self.base.write_json(name, note)

    def get_file(self, name, local):
        kept = self.served / self._full(name)
        if kept.exists():
            local.parent.mkdir(parents=True, exist_ok=True)
            if kept.resolve() != Path(local).resolve():
                shutil.copyfile(kept, local)
            return True
        return self.base.get_file(name, local)


def key(home: Path) -> str:
    """This laptop's key for its file server (made once, kept in the worker's folder)."""
    p = home / "files-key.txt"
    if not p.exists():
        p.write_text(secrets.token_urlsafe(24), encoding="utf-8")
    return p.read_text(encoding="utf-8").strip()


def serve(served: Path, the_key: str, port: int = PORT) -> threading.Thread | None:
    """Start the file server on 127.0.0.1 in the background; None if the port is taken."""

    class Handler(http.server.BaseHTTPRequestHandler):
        def _cors(self):
            self.send_header("Access-Control-Allow-Origin", self.headers.get("Origin") or "*")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Access-Control-Allow-Headers", "Range")
            self.send_header("Access-Control-Expose-Headers", "Content-Range, Content-Length, Accept-Ranges, Content-Disposition")
            self.send_header("Vary", "Origin")

        def do_OPTIONS(self):  # noqa: N802 (the browser's preflight)
            self.send_response(204)
            self._cors()
            self.end_headers()

        def do_GET(self):  # noqa: N802
            url = urllib.parse.urlparse(self.path)
            q = urllib.parse.parse_qs(url.query)
            if (q.get("k") or [""])[0] != the_key:
                self.send_response(403); self._cors(); self.end_headers(); return
            if url.path == "/health":
                body = json.dumps({"ok": True}).encode()
                self.send_response(200); self._cors(); self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body); return
            rel = urllib.parse.unquote(url.path.removeprefix("/f/"))
            p = (served / rel).resolve()
            if not url.path.startswith("/f/") or served.resolve() not in p.parents or not p.is_file():
                self.send_response(404); self._cors(); self.end_headers(); return
            size = p.stat().st_size
            start, end = 0, size - 1
            m = re.match(r"bytes=(\d*)-(\d*)", self.headers.get("Range") or "")
            if m and (m.group(1) or m.group(2)):
                if m.group(1):
                    start = int(m.group(1)); end = int(m.group(2)) if m.group(2) else size - 1
                else:
                    start = max(0, size - int(m.group(2)))
                end = min(end, size - 1)
                self.send_response(206); self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            else:
                self.send_response(200)
            self._cors()
            self.send_header("Content-Type", mimetypes.guess_type(p.name)[0] or "application/octet-stream")
            if (q.get("dl") or [""])[0]:  # "Download for YouTube": save it rather than play it
                self.send_header("Content-Disposition", "attachment; filename*=UTF-8''" + urllib.parse.quote(p.name))
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(end - start + 1))
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            with open(p, "rb") as f:
                f.seek(start)
                left = end - start + 1
                try:
                    while left > 0:
                        chunk = f.read(min(1 << 20, left))
                        if not chunk:
                            break
                        self.wfile.write(chunk)
                        left -= len(chunk)
                except (ConnectionResetError, BrokenPipeError):
                    pass

        def log_message(self, *a):
            pass

    try:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
    except OSError:
        return None
    served.mkdir(parents=True, exist_ok=True)
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    return t
