"""The Supabase link for laptop workers (option A; schema: web/supabase/schema.sql, steps: docs/setup-supabase.md).

JSON lives in table `kv` (name → data); a file's bytes live in Storage bucket "link" under the same name, with a
`kv` row {"file": true, "size": …} so that `list` sees it. The worker signs in as the laptops' own Supabase user
(merryfarms4u+worker@…), whose password is kept on this laptop only, encrypted for this Windows user (DPAPI).
Only the Python standard library is used.
"""
from __future__ import annotations

import base64
import ctypes
import json
import mimetypes
import time
import urllib.error
import urllib.parse
import urllib.request
from ctypes import wintypes
from pathlib import Path

from link import Link, now

BUCKET = "link"
# The "Merry Farms Studio" project (docs/setup-supabase.md). Both are public by design: the database rules decide.
DEFAULT_URL = "https://cwgjwbhjlxnlbhmyqlnn.supabase.co"
DEFAULT_KEY = "sb_publishable_q9mBSpGjEofU63fVlsckBg_8W5q6U2p"
DEFAULT_EMAIL = "merryfarms4u+worker@gmail.com"


# ── Windows DPAPI: encrypt the password so only this Windows user on this laptop can read it back ──────────────
class _Blob(ctypes.Structure):
    _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]


def _dpapi(data: bytes, protect: bool) -> bytes:
    src = _Blob(len(data), ctypes.cast(ctypes.create_string_buffer(data, len(data)), ctypes.POINTER(ctypes.c_char)))
    out = _Blob()
    fn = ctypes.windll.crypt32.CryptProtectData if protect else ctypes.windll.crypt32.CryptUnprotectData
    if not fn(ctypes.byref(src), None, None, None, None, 0, ctypes.byref(out)):
        raise OSError("Windows could not encrypt/decrypt the worker password")
    try:
        return ctypes.string_at(out.pbData, out.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(out.pbData)


def protect(secret: str) -> str:
    return base64.b64encode(_dpapi(secret.encode(), True)).decode()


def unprotect(blob: str) -> str:
    return _dpapi(base64.b64decode(blob), False).decode()


class SupabaseLink(Link):
    def __init__(self, url: str, key: str, email: str, password: str):
        self.url, self.key, self.email, self.password = url.rstrip("/"), key, email, password
        self.token, self.expires = "", 0.0

    # ── HTTP ──────────────────────────────────────────────────────────────────────────────────────────────────
    def _auth(self) -> str:
        if time.time() > self.expires - 60:
            body = json.dumps({"email": self.email, "password": self.password}).encode()
            r = self._raw("POST", "/auth/v1/token?grant_type=password", body, {"content-type": "application/json"},
                          auth=False)
            d = json.loads(r)
            self.token, self.expires = d["access_token"], time.time() + int(d.get("expires_in", 3600))
        return self.token

    def _raw(self, method: str, path: str, body: bytes | None = None, headers: dict | None = None,
             auth: bool = True) -> bytes:
        h = {"apikey": self.key, **(headers or {})}
        if auth:
            h["authorization"] = f"Bearer {self._auth()}"
        req = urllib.request.Request(self.url + path, data=body, method=method, headers=h)
        for attempt in range(3):
            try:
                with urllib.request.urlopen(req, timeout=120) as resp:
                    return resp.read()
            except urllib.error.HTTPError as e:
                if e.code in (401, 403) and auth and attempt == 0:
                    self.expires = 0  # token expired or revoked: sign in again once
                    h["authorization"] = f"Bearer {self._auth()}"
                    req = urllib.request.Request(self.url + path, data=body, method=method, headers=h)
                    continue
                if e.code >= 500 and attempt < 2:
                    time.sleep(2 * (attempt + 1))
                    continue
                raise RuntimeError(f"Supabase {method} {path.split('?')[0]}: {e.code} {e.read()[:300]!r}") from None
            except urllib.error.URLError:
                if attempt < 2:
                    time.sleep(3 * (attempt + 1))
                    continue
                raise
        raise RuntimeError("unreachable")

    @staticmethod
    def _q(s: str) -> str:
        return urllib.parse.quote(s, safe="")

    @staticmethod
    def _obj(name: str) -> str:
        return "/".join(urllib.parse.quote(p, safe="") for p in name.split("/"))

    # ── Link ──────────────────────────────────────────────────────────────────────────────────────────────────
    def read_json(self, name, default=None):
        rows = json.loads(self._raw("GET", f"/rest/v1/kv?select=data&name=eq.{self._q(name)}"))
        return rows[0]["data"] if rows else default

    def write_json(self, name, data):
        body = json.dumps({"name": name, "data": data, "updated_at": now()}, ensure_ascii=False).encode()
        self._raw("POST", "/rest/v1/kv?on_conflict=name", body,
                  {"content-type": "application/json", "prefer": "resolution=merge-duplicates,return=minimal"})

    def _rows(self, pattern: str, select: str) -> list[dict]:
        out, step = [], 1000
        while True:
            page = json.loads(self._raw(
                "GET", f"/rest/v1/kv?select={select}&name=like.{self._q(pattern)}&order=name&offset={len(out)}&limit={step}"))
            out += page
            if len(page) < step:
                return out

    def list(self, prefix):
        literal = prefix.replace("\\", "\\\\").replace("_", "\\_").replace("%", "\\%")
        return [r["name"] for r in self._rows(literal + "*", "name")]

    def has_queued(self) -> bool:
        """Is any job waiting, for any studio? One tiny request (at most one row's name), so an idle laptop can look
        every few seconds and a "Hear it" or a build starts at once."""
        page = json.loads(self._raw("GET", f"/rest/v1/kv?select=name&name=like.{self._q('*jobs/*.json')}"
                                           f"&data->>state=eq.queued&limit=1"))
        return bool(page)

    def jobs(self):
        """One request for every job (the default reads them one by one)."""
        out = []
        for r in self._rows("episodes/*/jobs/*.json", "name,data"):
            j = r["data"]
            if isinstance(j, dict) and "state" in j:
                j["_name"] = r["name"]
                out.append(j)
        return sorted(out, key=lambda j: (j.get("created", ""), j.get("seq", 0)))

    def put_file(self, local, name):
        data = Path(local).read_bytes()
        kind = mimetypes.guess_type(name)[0] or "application/octet-stream"
        self._raw("POST", f"/storage/v1/object/{BUCKET}/{self._obj(name)}", data,
                  {"content-type": kind, "x-upsert": "true", "cache-control": "no-cache"})
        self.write_json(name, {"file": True, "size": len(data)})

    def get_file(self, name, local):
        try:
            data = self._raw("GET", f"/storage/v1/object/authenticated/{BUCKET}/{self._obj(name)}")
        except RuntimeError as e:
            if " 400 " in str(e) or " 404 " in str(e):
                return False
            raise
        local.parent.mkdir(parents=True, exist_ok=True)
        local.write_bytes(data)
        return True

    def delete(self, name):
        self._raw("DELETE", f"/rest/v1/kv?name=eq.{self._q(name)}")
        try:
            self._raw("DELETE", f"/storage/v1/object/{BUCKET}", json.dumps({"prefixes": [name]}).encode(),
                      {"content-type": "application/json"})
        except RuntimeError:
            pass
