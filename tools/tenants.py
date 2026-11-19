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


def served(base: Link, cfg: dict) -> list[str]:
    """The tenants this laptop works for: a portal laptop (no "tenant" in its settings) works for tenant #1 and every
    served tenant whose videos are made on the portal's laptops; a tenant's own laptop works only for that tenant."""
    own = cfg.get("tenant")
    if own and own != TENANT1:
        return [own]
    data = base.read_json("tenants.json", {}) or {}
    listed = data.get("tenants", [])
    out = [TENANT1] + [t["id"] for t in listed
                       if t.get("id") and t["id"] != TENANT1 and t.get("status") in SERVED
                       and t.get("laptops", "portal") == "portal"]
    # studios made on the sign-up page are served before the portal has even looked, under review (the worker lets
    # them connect channels and add clips only); the Tenants page adds them to tenants.json, where they are approved
    known = {t.get("id") for t in listed}
    try:
        for name in base.list("signups/"):
            sid = name.rsplit("/", 1)[-1].removesuffix(".json")
            if name.endswith(".json") and sid and sid not in known and sid != TENANT1 and sid not in out:
                out.append(sid)
    except Exception:
        pass
    return out


def home_for(base_home: Path, tenant: str) -> Path:
    """This laptop's working folder for a tenant (tenant #1: the usual one)."""
    return base_home if tenant in ("", TENANT1) else base_home / "tenants" / tenant
