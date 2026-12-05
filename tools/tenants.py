"""Tenants (docs/channel-onboarding-plan.md): each family or creator is a tenant; everything it owns is kept under
`t/<tenant>/` in the link. Tenant #1, Merry Frames (portal-owned: Merry Farms and NivaJoyNithin), keeps today's
names exactly as they are, so nothing had to move.

    tenants.json (platform file, top of the link, written by the portal in the app):
      {"tenants": [{"id": "ravi-kitchen", "name": "…", "status": "review|trial|active|paused|ended",
                    "plan": "free", "laptops": "portal|own", "owners": ["…"], "created": "…"}],
       "plans": [{"id": "free", "name": "…", "videos_month": 8, "channels": 1, "storage_gb": 5, "claude": false}]}
"""
from __future__ import annotations

from pathlib import Path

from link import Link

TENANT1 = "merryframes"
SERVED = {"review", "trial", "active"}  # a paused or ended tenant gets no laptop time


def prefix(tenant: str) -> str:
    return "" if tenant in ("", TENANT1) else f"t/{tenant}/"


class PrefixLink(Link):
    """One tenant's view of the link: every name is kept under t/<tenant>/ (tenant #1: unchanged)."""

    def __init__(self, base: Link, tenant: str):
        self.base, self.tenant, self.pre = base, tenant, prefix(tenant)

    def __getattr__(self, attr):  # anything else (sizes, the storage address …) is the underlying link's
        return getattr(self.base, attr)

    def _n(self, name: str) -> str:
        return self.pre + name

    def read_json(self, name, default=None):
        return self.base.read_json(self._n(name), default)

    def write_json(self, name, data):
        self.base.write_json(self._n(name), data)

    def list(self, prefix_):
        return [n[len(self.pre):] for n in self.base.list(self._n(prefix_))]

    def put_file(self, local, name):
        self.base.put_file(local, self._n(name))

    def get_file(self, name, local):
        return self.base.get_file(self._n(name), local)

    def delete(self, name):
        self.base.delete(self._n(name))

    def jobs(self):
        if not self.pre:
            return self.base.jobs()
        rows = getattr(self.base, "_rows", None)
        if rows is None:  # a folder link: the plain way, through list and read
            return Link.jobs(self)
        out = []
        for r in rows(f"{self.pre}episodes/*/jobs/*.json", "name,data"):
            j = r["data"]
            if isinstance(j, dict) and "state" in j:
                j["_name"] = r["name"][len(self.pre):]
                out.append(j)
        return sorted(out, key=lambda j: (j.get("created", ""), j.get("seq", 0)))


OWN_LAPTOP = "own-laptop.json"  # t/<id>/own-laptop.json: written by a studio's own laptop (tools/worker.py)
_own_seen: dict[str, tuple[float, bool]] = {}


def has_own_laptop(base: Link, tenant: str) -> bool:
    """Whether a studio has set up its own laptop (then the portal's laptops leave its work to it). Looked up at most
    every 5 minutes per studio."""
    import time
    at, has = _own_seen.get(tenant, (0.0, False))
    if time.time() - at > 300:
        try:
            has = bool(base.read_json(f"t/{tenant}/{OWN_LAPTOP}", None))
        except Exception:
            pass
        _own_seen[tenant] = (time.time(), has)
    return has


def served(base: Link, cfg: dict) -> list[str]:
    """The tenants this laptop works for: a portal laptop (no "tenant" in its settings) works for tenant #1 and every
    served tenant whose videos are made on the portal's laptops, unless that studio has set up its own laptop; a
    tenant's own laptop works only for that tenant."""
    own = cfg.get("tenant")
    if own:  # a studio's own laptop, or a Merry Frames laptop set up with the setup file: only that studio
        return [own]
    data = base.read_json("tenants.json", {}) or {}
    listed = data.get("tenants", [])
    out = [TENANT1] + [t["id"] for t in listed
                       if t.get("id") and t["id"] != TENANT1 and t.get("status") in SERVED
                       and t.get("laptops", "portal") == "portal" and not has_own_laptop(base, t["id"])]
    # studios made on the sign-up page are served before the portal has even looked, under review (the worker lets
    # them connect channels and add clips only); the Tenants page adds them to tenants.json, where they are approved
    known = {t.get("id") for t in listed}
    try:
        for name in base.list("signups/"):
            sid = name.rsplit("/", 1)[-1].removesuffix(".json")
            if name.endswith(".json") and sid and sid not in known and sid != TENANT1 and sid not in out                     and not has_own_laptop(base, sid):
                out.append(sid)
    except Exception:
        pass
    return out


def home_for(base_home: Path, tenant: str) -> Path:
    """This laptop's working folder for a tenant (tenant #1: the usual one)."""
    return base_home if tenant in ("", TENANT1) else base_home / "tenants" / tenant


def all_ids(base: Link) -> list[str]:
    """Every studio the portal knows of (tenants.json and sign-ups), except tenant #1."""
    ids = [t["id"] for t in (base.read_json("tenants.json", {}) or {}).get("tenants", []) if t.get("id")]
    try:
        ids += [n.rsplit("/", 1)[-1].removesuffix(".json") for n in base.list("signups/") if n.endswith(".json")]
    except Exception:
        pass
    return sorted({i for i in ids if i and i != TENANT1})


def share_google_client(base: Link) -> str:
    """Put the Google client's PUBLIC id (never its secret) into every studio's space as google-client.json, so a
    studio with only its own laptop can still sign in to Google in the app (its own Drive). Portal laptops only."""
    import youtube
    info = youtube.client_info()
    if not info.get("client_id"):
        return "no Google client on this laptop to share"
    data = {"client_id": info["client_id"], "kind": info.get("kind", "")}
    n = 0
    for t in all_ids(base):
        view = PrefixLink(base, t)
        if view.read_json("google-client.json", None) != data:
            view.write_json("google-client.json", data)
            n += 1
    return f"Google client id shared with {n} studio(s)"
