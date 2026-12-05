"""Publishing to YouTube (phase 4) with the free YouTube Data API v3, standard library only.

    PY tools/youtube.py connect merryfarms        once per channel: a browser opens, sign in with the channel's
    PY tools/youtube.py connect nivajoynithin     Google account, choose the channel, allow (docs/setup-youtube.md)
    PY tools/youtube.py status                    which channels are connected

The Google Cloud OAuth client is read from %LOCALAPPDATA%\\MerryFarmsWorker\\youtube-client.json: a "Web application"
client (one client for everything: connecting channels from the app, and Drive uploads from phones) or the older
"Desktop app" one. It need not be copied there by hand: the laptop picks up the newest client_secret_*.json from the
Downloads folder (what Google Cloud's "Download JSON" saves) by itself (install_client_download).

Connecting from the app (any phone or computer): the owner signs in to Google on the app's /connect page; the one-time
code reaches this laptop as a job and exchange() turns it into the lasting access, kept here only.
Each channel's refresh token is kept on this laptop only, encrypted for this Windows user (DPAPI), in
%LOCALAPPDATA%\\MerryFarmsWorker\\youtube\\<channel>.json. Used by the worker's `publish`, `unpublish` and `remove`
jobs. Quota (free 10,000 units a day per Cloud project): an upload 1,600, a thumbnail 50, captions 400, a playlist
entry 50, so about two videos a day on both channels.
"""
from __future__ import annotations

import http.server
import json
import mimetypes
import os
import secrets
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import webbrowser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from link_supabase import protect, unprotect  # noqa: E402  (DPAPI helpers)

HOME = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "MerryFarmsWorker"
CLIENT = HOME / "youtube-client.json"  # the Google Cloud client in use (see use_clients)
# Which client a studio uses (the worker sets these per studio, use_clients): its own client file first, then the one
# Merry Frames lets it use (Tenants → YouTube uploads); tenant #1 uses this laptop's own. A client file found in
# Downloads is installed only where DOWNLOAD_TO says (never on a portal laptop working for a studio).
CHOICES: list[Path] = [CLIENT]
DOWNLOAD_TO: Path | None = CLIENT
TOKENS = HOME / "youtube"  # the studio being worked for (the worker points it at the studio's own folder)
SCOPES = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.force-ssl"]
DOWNLOADS = [Path.home() / "Downloads", Path.home() / "OneDrive" / "Downloads"]
import channels as _channels  # noqa: E402
CHANNELS = {c["id"]: c["name"] for c in _channels.load()}  # id → name, from channels.json
API = "https://www.googleapis.com/youtube/v3"
UPLOAD = "https://www.googleapis.com/upload/youtube/v3"


class YouTubeError(RuntimeError):
    pass


def install_client_download() -> bool:
    """Take the newest Google Cloud client file from Downloads (client_secret_<id>.apps.googleusercontent.com.json)
    when this laptop has none yet, or when a newer one was downloaded. Returns whether one was installed."""
    found = sorted((f for d in DOWNLOADS if d.exists() for f in d.glob("client_secret_*.json")), key=lambda f: f.stat().st_mtime)
    if not found:
        return False
    newest = found[-1]
    to = DOWNLOAD_TO
    if to is None or (to.exists() and to.stat().st_mtime >= newest.stat().st_mtime):
        return False
    try:
        data = json.loads(newest.read_text(encoding="utf-8"))
    except Exception:
        return False
    c = data.get("web") or data.get("installed")
    if not c or not c.get("client_id") or not c.get("client_secret"):
        return False
    to.parent.mkdir(parents=True, exist_ok=True)
    to.write_text(json.dumps(data), encoding="utf-8")
    return True


def use_clients(choices: list[Path], download_to: Path | None) -> None:
    """The clients a studio may use, best first, and where a downloaded client file goes (None: nowhere)."""
    global CHOICES, DOWNLOAD_TO
    CHOICES, DOWNLOAD_TO = list(choices), download_to
    pick_client()


def pick_client() -> Path | None:
    """The client in use now: a newer file from Downloads first (where allowed), then the first choice there is."""
    global CLIENT
    install_client_download()
    CLIENT = next((p for p in CHOICES if p.exists()), CHOICES[0])
    return CLIENT if CLIENT.exists() else None


def client_info(path: Path | None = None) -> dict:
    """What the app may know about the client: its public id and type (never the secret)."""
    path = path or pick_client()
    if not path or not path.exists():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    kind = "web" if "web" in data else "desktop"
    c = data.get("web") or data.get("installed") or {}
    return {"client_id": c.get("client_id", ""), "kind": kind, "redirects": c.get("redirect_uris", [])}


def _client() -> dict:
    if not pick_client():
        raise YouTubeError("No Google Cloud client for this studio on this laptop yet: put your own client file "
                           "(Download JSON in Google Cloud) in Downloads, or ask Merry Frames to switch on YouTube "
                           "uploads for your studio (Help → Uploading by the laptop)")
    data = json.loads(CLIENT.read_text(encoding="utf-8"))
    return data.get("installed") or data.get("web") or data


def _post_form(url: str, fields: dict) -> dict:
    req = urllib.request.Request(url, data=urllib.parse.urlencode(fields).encode(), method="POST",
                                 headers={"content-type": "application/x-www-form-urlencoded"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise YouTubeError(f"Google sign-in: {e.code} {e.read()[:300]!r}") from None


# ── connecting a channel (once) ─────────────────────────────────────────────────────────────────────────────
def connect(channel: str) -> str:
    """Browser sign-in with a loopback address on this laptop; keeps the refresh token encrypted."""
    c = _client()
    state = secrets.token_urlsafe(16)
    got: dict = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            got.update({k: v[0] for k, v in q.items()})
            self.send_response(200)
            self.send_header("content-type", "text/html; charset=utf-8")
            self.end_headers()
            ok = "code" in got and got.get("state") == state
            self.wfile.write(("<h2>Merry Frames Studio</h2><p>" + ("Connected. You can close this tab." if ok else
                              "Something went wrong; go back to the laptop.") + "</p>").encode())

        def log_message(self, *a):
            pass

    server = http.server.HTTPServer(("127.0.0.1", 0), Handler)
    redirect = f"http://127.0.0.1:{server.server_port}"
    url = "https://accounts.google.com/o/oauth2/v2/auth?" + urllib.parse.urlencode({
        "client_id": c["client_id"], "redirect_uri": redirect, "response_type": "code", "scope": " ".join(SCOPES),
        "access_type": "offline", "prompt": "consent select_account", "state": state})
    print(f"Sign in with the Google account of the {CHANNELS[channel]} channel in the browser that opens.\n{url}")
    webbrowser.open(url)
    thread = threading.Thread(target=server.handle_request, daemon=True)
    thread.start()
    thread.join(timeout=300)
    server.server_close()
    if got.get("state") != state or "code" not in got:
        raise YouTubeError(f"sign-in not finished: {got.get('error', 'no answer within 5 minutes')}")
    return exchange(channel, got["code"], redirect)


def exchange(channel: str, code: str, redirect: str) -> str:
    """The one-time code from Google's sign-in → the lasting access for the channel, kept on this laptop (DPAPI)."""
    c = _client()
    tok = _post_form("https://oauth2.googleapis.com/token", {
        "code": code, "client_id": c["client_id"], "client_secret": c.get("client_secret", ""),
        "redirect_uri": redirect, "grant_type": "authorization_code"})
    if "refresh_token" not in tok:
        raise YouTubeError("Google gave no refresh token; remove the app's access in the Google account and try again")
    yt = YouTube(channel, access=tok["access_token"], expires=time.time() + tok.get("expires_in", 3600))
    me = yt.get("channels", {"part": "snippet", "mine": "true"})
    if not me.get("items"):
        raise YouTubeError("that Google account has no YouTube channel")
    info = me["items"][0]
    TOKENS.mkdir(parents=True, exist_ok=True)
    (TOKENS / f"{channel}.json").write_text(json.dumps({
        "refresh": protect(tok["refresh_token"]), "channel_id": info["id"], "title": info["snippet"]["title"],
        "connected": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}, indent=1), encoding="utf-8")
    return f"{CHANNELS[channel]}: connected to the YouTube channel “{info['snippet']['title']}”"


def _seconds(iso: str) -> int:
    """'PT1M5S' → 65."""
    import re
    m = re.match(r"P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", iso or "")
    if not m:
        return 0
    d, h, mi, s = (int(x or 0) for x in m.groups())
    return ((d * 24 + h) * 60 + mi) * 60 + s


def video_entry(v: dict) -> dict:
    """What the app shows for one video on YouTube."""
    sn, st, stats = v.get("snippet", {}), v.get("status", {}), v.get("statistics", {})
    secs = _seconds((v.get("contentDetails") or {}).get("duration", ""))
    thumbs = sn.get("thumbnails") or {}
    text = f"{sn.get('title', '')} {sn.get('description', '')}".lower()
    return {"id": v["id"], "url": f"https://youtu.be/{v['id']}", "title": sn.get("title", ""),
            "description": sn.get("description", ""), "published": sn.get("publishedAt"),
            "privacy": st.get("privacyStatus"), "publish_at": st.get("publishAt"), "seconds": secs,
            "short": secs <= 60 or (secs <= 180 and "#shorts" in text),
            "views": int(stats.get("viewCount", 0) or 0), "likes": int(stats.get("likeCount", 0) or 0),
            "comments": int(stats.get("commentCount", 0) or 0),
            "thumb": (thumbs.get("medium") or thumbs.get("default") or {}).get("url", "")}


def connected(tokens: Path | None = None) -> dict[str, dict]:
    """The channels connected on this laptop for one studio (default: the one being worked for)."""
    out = {}
    folder = tokens or TOKENS
    for p in sorted(folder.glob("*.json")) if folder.exists() else []:
        try:
            d = json.loads(p.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        out[p.stem] = {"title": d.get("title"), "channel_id": d.get("channel_id"), "connected": d.get("connected")}
    return out


# ── the API ─────────────────────────────────────────────────────────────────────────────────────────────────
class YouTube:
    def __init__(self, channel: str, access: str = "", expires: float = 0):
        self.channel, self.access, self.expires = channel, access, expires

    def _token(self) -> str:
        if time.time() < self.expires - 60:
            return self.access
        p = TOKENS / f"{self.channel}.json"
        if not p.exists():
            raise YouTubeError(f"{CHANNELS[self.channel]} is not connected on this laptop: run tools/youtube.py connect {self.channel}")
        d = json.loads(p.read_text(encoding="utf-8"))
        c = _client()
        tok = _post_form("https://oauth2.googleapis.com/token", {
            "client_id": c["client_id"], "client_secret": c.get("client_secret", ""),
            "refresh_token": unprotect(d["refresh"]), "grant_type": "refresh_token"})
        self.access, self.expires = tok["access_token"], time.time() + tok.get("expires_in", 3600)
        return self.access

    def call(self, method: str, url: str, body: bytes | None = None, headers: dict | None = None) -> tuple[int, dict, bytes]:
        h = {"authorization": f"Bearer {self._token()}", **(headers or {})}
        req = urllib.request.Request(url, data=body, method=method, headers=h)
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                return r.status, dict(r.headers), r.read()
        except urllib.error.HTTPError as e:
            raw = e.read()
            if e.code == 308:  # resumable upload: "resume incomplete"
                return 308, dict(e.headers), raw
            try:
                msg = json.loads(raw)["error"]["message"]
            except Exception:
                msg = raw[:300]
            raise YouTubeError(f"YouTube {method} {url.split('?')[0].rsplit('/', 1)[-1]}: {e.code} {msg}") from None

    def get(self, what: str, params: dict) -> dict:
        _, _, raw = self.call("GET", f"{API}/{what}?{urllib.parse.urlencode(params)}")
        return json.loads(raw)

    def send(self, method: str, what: str, params: dict, data: dict) -> dict:
        _, _, raw = self.call(method, f"{API}/{what}?{urllib.parse.urlencode(params)}", json.dumps(data).encode(),
                              {"content-type": "application/json; charset=utf-8"})
        return json.loads(raw) if raw else {}

    def upload_video(self, path: Path, snippet: dict, status: dict, progress=lambda m: None) -> str:
        """Resumable upload in 8 MB pieces; returns the video id."""
        size = path.stat().st_size
        meta = json.dumps({"snippet": snippet, "status": status}).encode()
        _, headers, _ = self.call("POST", f"{UPLOAD}/videos?uploadType=resumable&part=snippet,status", meta, {
            "content-type": "application/json; charset=utf-8", "x-upload-content-type": "video/mp4",
            "x-upload-content-length": str(size)})
        where = headers.get("Location") or headers.get("location")
        if not where:
            raise YouTubeError("YouTube did not start the upload")
        chunk, sent = 8 * 1024 * 1024, 0
        with open(path, "rb") as f:
            while sent < size:
                f.seek(sent)
                part = f.read(chunk)
                code, h, raw = self.call("PUT", where, part, {
                    "content-type": "video/mp4", "content-range": f"bytes {sent}-{sent + len(part) - 1}/{size}"})
                if code in (200, 201):
                    return json.loads(raw)["id"]
                rng = h.get("Range") or h.get("range")
                sent = int(rng.split("-")[1]) + 1 if rng else sent + len(part)
                progress(f"uploading {path.name}: {sent * 100 // size}%")
        raise YouTubeError("upload ended without a video id")

    def set_banner(self, png: Path) -> str:
        """The channel's banner (2560×1440 PNG, under 6 MB): uploaded, then set on the channel, keeping every other
        branding setting (name, description, keywords …) as it is."""
        _, _, raw = self.call("POST", f"{UPLOAD}/channelBanners/insert?uploadType=media", png.read_bytes(), {"content-type": "image/png"})
        url = json.loads(raw)["url"]
        me = (self.get("channels", {"part": "brandingSettings", "mine": "true"}).get("items") or [None])[0]
        if not me:
            raise YouTubeError("this Google account has no YouTube channel")
        bs = me.get("brandingSettings") or {}
        bs.setdefault("image", {})["bannerExternalUrl"] = url
        self.send("PUT", "channels", {"part": "brandingSettings"}, {"id": me["id"], "brandingSettings": bs})
        return url

    def set_watermark(self, png: Path) -> None:
        """The small logo YouTube shows in the corner of every video on the channel (bottom right, whole video)."""
        me = (self.get("channels", {"part": "id", "mine": "true"}).get("items") or [None])[0]
        if not me:
            raise YouTubeError("this Google account has no YouTube channel")
        boundary = uuid.uuid4().hex
        meta = json.dumps({"timing": {"type": "offsetFromStart", "offsetMs": 0},  # whole video: no duration (0 is refused)
                           "position": {"type": "corner", "cornerPosition": "bottomRight"}})
        body = (f"--{boundary}\r\ncontent-type: application/json; charset=utf-8\r\n\r\n{meta}\r\n"
                f"--{boundary}\r\ncontent-type: image/png\r\n\r\n").encode() + png.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
        self.call("POST", f"{UPLOAD}/watermarks/set?channelId={me['id']}&uploadType=multipart", body,
                  {"content-type": f"multipart/related; boundary={boundary}"})

    def unset_watermark(self) -> None:
        """Take the channel's YouTube watermark off (when the logo is put into the videos themselves instead)."""
        me = (self.get("channels", {"part": "id", "mine": "true"}).get("items") or [None])[0]
        if not me:
            raise YouTubeError("this Google account has no YouTube channel")
        self.call("POST", f"{UPLOAD.replace('/upload', '')}/watermarks/unset?channelId={me['id']}")

    def set_thumbnail(self, video_id: str, png: Path) -> None:
        kind = "image/jpeg" if png.suffix.lower() in (".jpg", ".jpeg") else "image/png"
        self.call("POST", f"{UPLOAD}/thumbnails/set?videoId={video_id}", png.read_bytes(), {"content-type": kind})

    def library(self, most: int = 500) -> dict:
        """Every video on the channel (newest first, up to `most`): title, description, privacy, when, length,
        views, likes, comments, thumbnail. Costs about 2 units of the daily 10,000 per 50 videos."""
        me = (self.get("channels", {"part": "id,snippet,contentDetails,statistics", "mine": "true"}).get("items") or [None])[0]
        if not me:
            raise YouTubeError("this Google account has no YouTube channel")
        uploads = me["contentDetails"]["relatedPlaylists"]["uploads"]
        ids, page = [], ""
        while len(ids) < most:
            params = {"part": "contentDetails", "playlistId": uploads, "maxResults": 50}
            if page:
                params["pageToken"] = page
            r = self.get("playlistItems", params)
            ids += [i["contentDetails"]["videoId"] for i in r.get("items", [])]
            page = r.get("nextPageToken", "")
            if not page:
                break
        videos = []
        for k in range(0, len(ids), 50):
            r = self.get("videos", {"part": "snippet,status,statistics,contentDetails", "id": ",".join(ids[k:k + 50])})
            for v in r.get("items", []):
                videos.append(video_entry(v))
        videos.sort(key=lambda v: v.get("published") or "", reverse=True)
        stats = me.get("statistics") or {}
        return {"channel_id": me["id"], "title": me["snippet"]["title"], "subscribers": int(stats.get("subscriberCount", 0) or 0),
                "views": int(stats.get("viewCount", 0) or 0), "count": len(videos), "videos": videos}

    def video(self, video_id: str) -> dict | None:
        r = self.get("videos", {"part": "snippet,status,statistics,contentDetails", "id": video_id})
        return video_entry(r["items"][0]) if r.get("items") else None

    def update_video(self, video_id: str, title: str | None = None, description: str | None = None,
                     privacy: str | None = None) -> None:
        """Change a video's title, description or privacy (the rest of its details kept as they are)."""
        cur = self.get("videos", {"part": "snippet,status", "id": video_id}).get("items") or []
        if not cur:
            raise YouTubeError("this video is not on the channel any more")
        v = cur[0]
        if title is not None or description is not None:
            sn = v["snippet"]
            body = {"id": video_id, "snippet": {"title": (title if title is not None else sn["title"])[:100],
                                                "description": (description if description is not None else sn.get("description", ""))[:5000],
                                                "categoryId": sn.get("categoryId", "22"), "tags": sn.get("tags", []),
                                                **({"defaultLanguage": sn["defaultLanguage"]} if sn.get("defaultLanguage") else {}),
                                                **({"defaultAudioLanguage": sn["defaultAudioLanguage"]} if sn.get("defaultAudioLanguage") else {})}}
            self.send("PUT", "videos", {"part": "snippet"}, body)
        if privacy:
            st = {k: v["status"][k] for k in ("privacyStatus", "embeddable", "license", "publicStatsViewable",
                                              "selfDeclaredMadeForKids") if k in v["status"]}
            st["privacyStatus"] = privacy
            if privacy != "private":
                st.pop("publishAt", None)  # showing it now cancels a planned time
            self.send("PUT", "videos", {"part": "status"}, {"id": video_id, "status": st})

    def add_captions(self, video_id: str, srt: Path, language: str = "ta", name: str = "தமிழ்") -> None:
        boundary = uuid.uuid4().hex
        meta = json.dumps({"snippet": {"videoId": video_id, "language": language, "name": name}})
        body = (f"--{boundary}\r\ncontent-type: application/json; charset=utf-8\r\n\r\n{meta}\r\n"
                f"--{boundary}\r\ncontent-type: application/octet-stream\r\n\r\n").encode() + srt.read_bytes() + \
               f"\r\n--{boundary}--\r\n".encode()
        self.call("POST", f"{UPLOAD}/captions?uploadType=multipart&part=snippet", body,
                  {"content-type": f"multipart/related; boundary={boundary}"})

    def playlist(self, title: str) -> str:
        """The channel's playlist with this title, made if missing."""
        page = ""
        while True:
            d = self.get("playlists", {"part": "snippet", "mine": "true", "maxResults": 50, **({"pageToken": page} if page else {})})
            for p in d.get("items", []):
                if p["snippet"]["title"] == title:
                    return p["id"]
            page = d.get("nextPageToken", "")
            if not page:
                break
        made = self.send("POST", "playlists", {"part": "snippet,status"},
                         {"snippet": {"title": title, "defaultLanguage": "ta"}, "status": {"privacyStatus": "public"}})
        return made["id"]

    def add_to_playlist(self, playlist_id: str, video_id: str) -> None:
        self.send("POST", "playlistItems", {"part": "snippet"},
                  {"snippet": {"playlistId": playlist_id, "resourceId": {"kind": "youtube#video", "videoId": video_id}}})

    def set_privacy(self, video_id: str, privacy: str) -> None:
        self.send("PUT", "videos", {"part": "status"}, {"id": video_id, "status": {"privacyStatus": privacy}})

    def delete(self, video_id: str) -> None:
        self.call("DELETE", f"{API}/videos?id={video_id}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) >= 3 and sys.argv[1] == "connect" and sys.argv[2] in CHANNELS:
        print(connect(sys.argv[2]))
    elif len(sys.argv) >= 2 and sys.argv[1] == "status":
        c = connected()
        for ch, name in CHANNELS.items():
            print(f"{name}: " + (f"connected to “{c[ch]['title']}” ({c[ch]['connected']})" if ch in c else "not connected"))
    else:
        print(__doc__)
