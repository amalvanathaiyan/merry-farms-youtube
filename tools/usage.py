"""Usage of the free Supabase space, studio by studio (the portal's Usage page).

Every studio shares one free Supabase project: 1 GB of files (storage) and 500 MB of database. One studio's drafts
can fill it for everybody, so once a day a portal laptop measures who uses what and writes usage.json (the platform's
own record, next to tenants.json):

    {"at", "laptop", "limits": {"files", "database"},
     "total": {"files", "database", "records", "on_laptops"},
     "database_exact": <bytes from Supabase, if the usage SQL is in>,
     "studios": {"<id>": {"files", "database", "records", "on_laptops", "kinds": {kind: bytes}, "biggest": [[name, bytes], …]}}}

files: bytes in Supabase storage (a big file kept on a laptop counts only its small phone copy); on_laptops: the big
files kept on laptops instead (Settings → Where big files are kept); database: the records' size as text, a close
lower estimate of what Supabase counts.
"""
from __future__ import annotations

import json
import re

from tenants import TENANT1

GIB = 1024 ** 3
MIB = 1024 ** 2
LIMITS = {"files": 1 * GIB, "database": 500 * MIB}  # Supabase free plan
ROW_OVERHEAD = 60  # bytes a row costs besides its text (row header, index entry), roughly
KINDS = [("drafts", re.compile(r"^episodes/[^/]+/out/")), ("clip copies", re.compile(r"^proxies/")),
         ("pictures", re.compile(r"^(analysis|thumbs|art)/")), ("voices", re.compile(r"^episodes/[^/]+/(rec|voice)/")),
         ("music", re.compile(r"^music/")), ("shared from phones", re.compile(r"^incoming/"))]


def split(name: str) -> tuple[str, str]:
    """(studio id, name inside the studio): t/<id>/… for every studio but the portal's own."""
    if name.startswith("t/"):
        parts = name.split("/", 2)
        if len(parts) == 3:
            return parts[1], parts[2]
    return TENANT1, name


def kind_of(name: str) -> str:
    return next((k for k, rx in KINDS if rx.search(name)), "other")


def measure(rows: list[tuple[str, object]]) -> dict:
    studios: dict[str, dict] = {}
    for name, data in rows:
        sid, inner = split(name)
        st = studios.setdefault(sid, {"files": 0, "database": 0, "records": 0, "on_laptops": 0, "kinds": {}, "_big": []})
        st["records"] += 1
        st["database"] += len(name.encode()) + len(json.dumps(data, ensure_ascii=False).encode()) + ROW_OVERHEAD
        if isinstance(data, dict) and data.get("file"):
            size = int(data.get("size", 0) or 0)
            online = int(data.get("phone_size", 0) or 0) if data.get("local") else size
            if data.get("local"):
                st["on_laptops"] += size
            st["files"] += online
            k = kind_of(inner)
            st["kinds"][k] = st["kinds"].get(k, 0) + online
            if online:
                st["_big"].append((inner, online))
    for st in studios.values():
        st["biggest"] = [list(x) for x in sorted(st.pop("_big"), key=lambda x: -x[1])[:5]]
    total = {k: sum(s[k] for s in studios.values()) for k in ("files", "database", "records", "on_laptops")}
    return {"limits": LIMITS, "total": total, "studios": studios}


def exact_database(base) -> int | None:
    """The database's real size, when the usage SQL (the end of web/supabase/2026-11-17-tenants.sql) is in; else None."""
    raw = getattr(base, "_raw", None)
    if raw is None:
        return None
    try:
        return int(json.loads(raw("POST", "/rest/v1/rpc/database_size", b"{}", {"content-type": "application/json"})))
    except Exception:
        return None
