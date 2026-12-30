"""Filme und Serien aus Stremio (mit Real-Debrid / HTTP-Streams): Bibliothek, Kataloge, Suche, Quellen und Start für film.py.

Antworten der Addons sind fremde Daten, und ihre Adressen enthalten oft Schlüssel: Sie stehen nur in Dateien
mit 0600 und nie in Protokollen, Fehlertexten oder Kommandozeilen.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from functools import partial
import hashlib
import http.client
import json
import os
import re
import shutil
import sys
import textwrap
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from ablage import read as _read, write
from filme import TRAILER
from folgen import following, play_name
from konsolen import Fehler

API = "https://api.strem.io/api"
CINEMETA = "https://v3-cinemeta.strem.io"
TIMEOUT_S = 15
SUB_TIMEOUT_S = 6
MAX_ANSWER = 30_000_000
# Wie in mediathek.py: ab 93 % gesehen, unter 60 Sek. noch nicht angefangen.
SEEN = 0.93
LOOKED_S = 60
# Länger sollen die Adressen der Quellen nicht gelten; Debrid-Links laufen ab.
STREAMS_S = 30 * 60
KINDS = ("movie", "series")
# So lange gelten die Listen unter „Entdecken“, und so alt darf eine Folge unter „Neue Folgen“ sein.
DISCOVER_S = 6 * 3600
FRESH_DAYS = 60
ROWS_MAX = 12
USER_AGENT = "Heimspiel/1.0"
SUB_LANGS = {"de": "de", "deu": "de", "ger": "de", "en": "en", "eng": "en"}
# Je Sprache; ein beliebter Film hat sonst Dutzende.
SUBS_MAX = 6
SOURCES = {"bluray": re.compile(r"blu-?ray|bd-?rip|br-?rip|remux", re.I), "web": re.compile(r"web", re.I), "hdtv": re.compile(r"hdtv", re.I), "dvd": re.compile(r"dvd", re.I)}
DEAF = re.compile(r"[ ._\[(-](hi|sdh|cc)[ ._\])-]", re.I)

GERMAN_RE = re.compile(r"(🇩🇪|\b(?:german|deutsch|ger|deu|dl|multi)\b)", re.I)
RES_RE = re.compile(r"\b(2160p|4k|uhd|1080p|720p|480p)\b", re.I)
HDR_RE = re.compile(r"\b(dv|dolby\s*vision|hdr10\+?|hdr)\b", re.I)
SIZE_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*(gb|mb|gib|mib)\b", re.I)
CACHED_RE = re.compile(r"(⚡|\[rd\+\]|rd\+|cached)", re.I)
HEADER_NAME = re.compile(r"[A-Za-z0-9!#$%&'*+.^_`|~-]+")
CONTROL = re.compile(r"[\x00-\x1f\x7f]")
YOUTUBE_ID = re.compile(r"[\w-]{6,20}")

_write = partial(write, mode=0o600)


class Netz(Exception):
    """Fehlgeschlagene Anfrage; der Text nennt nie die Adresse."""


def _dict(value) -> dict:
    return value if isinstance(value, dict) else {}


def _list(value) -> list:
    return value if isinstance(value, list) else []


def _text(value, limit: int = 2000) -> str | None:
    return value.strip()[:limit] or None if isinstance(value, str) else None


def _int(value) -> int:
    try:
        return max(0, int(value))
    except (TypeError, ValueError, OverflowError):
        return 0


def _url(value) -> str | None:
    """Nur http(s), ohne Leer- und Steuerzeichen."""
    if isinstance(value, str) and value.startswith(("http://", "https://")) and not CONTROL.search(value) and " " not in value:
        return value
    return None


def _safe(key: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]", "_", key)[:120]


def _http_json(url: str, payload: dict | None = None, timeout: int = TIMEOUT_S) -> dict:
    try:
        if not _url(url):
            raise Netz("keine Webadresse")
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {"User-Agent": USER_AGENT, **({"Content-Type": "application/json"} if data is not None else {})}
        with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers), timeout=timeout) as r:
            return _dict(json.loads(r.read(MAX_ANSWER)))
    except urllib.error.HTTPError as e:
        raise Netz(f"HTTP {e.code}") from None
    # InvalidURL und Verwandte nennen die Adresse in ihrem Text, darum bleibt nur die Art des Fehlers.
    except (OSError, ValueError, http.client.HTTPException) as e:
        raise Netz(type(e).__name__) from None


def _log(*words):
    print("stremio", *words, file=sys.stderr, flush=True)


def _api(endpoint: str, payload: dict):
    try:
        body = _http_json(f"{API}/{endpoint}", payload)
    except Netz as e:
        _log(endpoint, e)
        raise Fehler("Stremio antwortet nicht. Besteht eine Internetverbindung?") from None
    if body.get("error"):
        raise Fehler(_text(_dict(body["error"]).get("message"), 200) or "Stremio hat die Anfrage abgelehnt.")
    return body.get("result")


def _base_url(transport: str) -> str:
    url = transport.strip()
    if url.endswith("/manifest.json"):
        url = url[:-len("/manifest.json")]
    return url.rstrip("/")


def _supports(manifest: dict, resource: str, kind: str, item_id: str) -> bool:
    for entry in _list(manifest.get("resources")):
        if entry == resource:
            types, prefixes = manifest.get("types"), manifest.get("idPrefixes")
        elif isinstance(entry, dict) and entry.get("name") == resource:
            types = entry.get("types") or manifest.get("types")
            prefixes = entry.get("idPrefixes", manifest.get("idPrefixes"))
        else:
            continue
        if kind in _list(types) and (not _list(prefixes) or any(isinstance(p, str) and item_id.startswith(p) for p in prefixes)):
            return True
    return False


def _catalogs(addon: dict, kind: str) -> list[tuple[dict, str]]:
    """Die Kataloge eines Addons für diese Art, je mit dem Anfang ihrer Adresse."""
    return [
        (cat, f"{addon['url']}/catalog/{kind}/{urllib.parse.quote(cat['id'], safe='')}")
        for cat in _list(_dict(addon.get("manifest")).get("catalogs"))
        if isinstance(cat, dict) and cat.get("type") == kind and isinstance(cat.get("id"), str)
    ]


def _day(value) -> str | None:
    """Nur der Tag, etwa 2026-12-23."""
    return value[:10] if isinstance(value, str) and re.match(r"\d{4}-\d\d-\d\d", value) else None


def _year(value) -> int | None:
    m = re.search(r"\b(19\d{2}|20\d{2})\b", str(value or ""))
    return int(m.group(1)) if m else None


def _runtime(value) -> int | None:
    m = re.search(r"\d+", str(value or ""))
    return int(m.group(0)) if m else None


def _iso_ts(value) -> int:
    if not isinstance(value, str):
        return 0
    try:
        return int(datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp())
    except (ValueError, OverflowError):
        return 0


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def _rating(value) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if 0 < number <= 10 else None


def _trailer(meta: dict) -> str | None:
    """Stremio nennt Trailer als Kennungen bei YouTube."""
    ids = [t.get("ytId") for t in _list(meta.get("trailerStreams")) if isinstance(t, dict)]
    ids += [t.get("source") for t in _list(meta.get("trailers")) if isinstance(t, dict) and t.get("type") in (None, "Trailer")]
    found = next((i for i in ids if isinstance(i, str) and YOUTUBE_ID.fullmatch(i)), None)
    return f"https://www.youtube.com/watch?v={found}" if found else None


def _normalize_meta(raw, kind: str | None = None) -> dict | None:
    raw = _dict(raw)
    item_id = _text(raw.get("id") or raw.get("_id"), 200)
    item_kind = raw.get("type") or kind
    if not item_id or CONTROL.search(item_id) or item_kind not in KINDS:
        return None
    genres = raw.get("genres") or raw.get("genre")
    return {
        "id": item_id,
        "kind": item_kind,
        "title": _text(raw.get("name"), 300) or item_id,
        "year": _year(raw.get("releaseInfo") or raw.get("year")),
        "released": _day(raw.get("released")),
        "poster": _url(raw.get("poster")),
        "backdrop": _url(raw.get("background")),
        "genres": [g for g in _list(genres) if isinstance(g, str) and g][:5],
        "runtime": _runtime(raw.get("runtime")),
        "rating": _rating(raw.get("imdbRating")),
        "overview": _text(raw.get("description"), 4000),
    }


def _headers(raw: dict) -> dict:
    wanted = _dict(_dict(_dict(raw.get("behaviorHints")).get("proxyHeaders")).get("request"))
    return {k: v for k, v in wanted.items() if isinstance(v, str) and HEADER_NAME.fullmatch(k) and not CONTROL.search(v)}


def _stream_info(raw, addon_name: str) -> dict | None:
    raw = _dict(raw)
    url = _url(raw.get("url"))
    if not url:
        return None
    name = _text(raw.get("name"), 200) or addon_name
    desc = _text(raw.get("description"), 600) or _text(raw.get("title"), 600) or ""
    combined = f"{name}\n{desc}"
    res_match = RES_RE.search(combined)
    res_raw = res_match.group(1).upper() if res_match else ""
    resolution = "4K" if res_raw in ("2160P", "4K", "UHD") else res_raw.lower()
    hdr_match = HDR_RE.search(combined)
    hdr_raw = hdr_match.group(1).upper() if hdr_match else ""
    hdr = "Dolby Vision" if "DV" in hdr_raw or "DOLBY" in hdr_raw else hdr_raw
    size_match = SIZE_RE.search(combined)
    size = ""
    if size_match:
        num = float(size_match.group(1).replace(",", "."))
        gb = num if size_match.group(2).lower().startswith("g") else num / 1024
        size = f"{gb:.1f} GB".replace(".", ",") if gb >= 1 else f"{int(num)} MB"
    german = bool(GERMAN_RE.search(combined))
    cached = bool(CACHED_RE.search(combined))
    res_score = {"4K": 40, "1080p": 30, "720p": 20, "480p": 10}.get(resolution, 15)
    first_line = next((line.strip() for line in desc.splitlines() if line.strip()), "")
    return {
        "id": hashlib.sha256(url.encode()).hexdigest()[:16],
        "url": url,
        "headers": _headers(raw),
        "addon": addon_name,
        "label": "  ·  ".join(filter(None, (resolution, hdr, "DE" if german else "", size, addon_name))) or name or "Stream",
        "detail": first_line or name,
        "file": _text(_dict(raw.get("behaviorHints")).get("filename"), 300) or combined,
        # So kennzeichnen Addons dieselbe Fassung über mehrere Folgen.
        "group": _text(_dict(raw.get("behaviorHints")).get("bingeGroup"), 300),
        "resolution": resolution,
        "hdr": hdr,
        "size": size,
        "german": german,
        "score": (100 if cached else 0) + (50 if german else 0) + res_score + (5 if hdr else 0),
    }


def _source(name: str) -> str | None:
    return next((source for source, pattern in SOURCES.items() if pattern.search(name)), None)


def _subtitle_info(raw: dict, file: str) -> dict:
    """Wozu ein Untertitel gehört, als Name fürs Menü, und wie gut das zur Datei passt."""
    name = " ".join(filter(None, (_text(raw.get(k), 300) for k in ("movieReleaseName", "subtitleFileName"))))
    group, form = _text(raw.get("releaseGroup"), 30), _text(raw.get("releaseFormat"), 30)
    deaf = bool(DEAF.search(f"{name} "))
    words = lambda text: set(re.findall(r"[a-z0-9]+", text.lower()))
    same_group = bool(group) and words(group) <= words(file)
    source = _source(f"{form or ''} {name}")
    # Filmname und Folge stehen bei allen gleich da: Erst was danach kommt, unterscheidet sie.
    rest = re.sub(r"^.*(s\d+ ?e\d+|\b\d+x\d+|\b(19|20)\d\d)\b", "", re.sub(r"[._]+", " ", _text(raw.get("movieReleaseName"), 300) or ""), flags=re.I).strip(" -[]()")
    title = " ".join(filter(None, (form, group))) or textwrap.shorten(rest, 24, placeholder=" …") or "ohne Angabe"
    return {
        "title": f"{title}, für Gehörlose" if deaf else title,
        "forced": "forced" in f"{name} {raw.get('url')}".lower(),
        "score": 4 * same_group + 3 * (source is not None and source == _source(file)) + len(words(name) & words(file)) / 20 - deaf,
    }


def _seasons(meta: dict) -> list[dict]:
    by_season: dict[int, dict[int, dict]] = {}
    for v in _list(meta.get("videos")):
        v = _dict(v)
        video_id = _text(v.get("id"), 200)
        season, episode = _int(v.get("season")), _int(v.get("episode") or v.get("number"))
        if not video_id or CONTROL.search(video_id) or (season == 0 and episode == 0):
            continue
        by_season.setdefault(season, {})[episode] = {
            "season": season,
            "episode": episode,
            "videoId": video_id,
            "title": _text(v.get("name"), 300) or _text(v.get("title"), 300),
            "airDate": _day(v.get("released")),
            "overview": _text(v.get("overview"), 4000) or _text(v.get("description"), 4000),
            "still": _url(v.get("thumbnail")),
        }
    return [{"season": s, "episodes": [by_season[s][e] for e in sorted(by_season[s])]} for s in sorted(by_season, key=lambda n: (n == 0, n))]


def _new_item(meta: dict, now: str, temp: bool) -> dict:
    """Ein Eintrag, wie Stremio ihn anlegt: `temp` nur gesehen, nicht in der Bibliothek."""
    return {
        "_id": meta["id"], "name": meta["title"], "type": meta["kind"], "poster": meta.get("poster") or "", "posterShape": "poster",
        "removed": temp, "temp": temp, "_ctime": now, "_mtime": now,
        "state": {"lastWatched": now, "timeWatched": 0, "timeOffset": 0, "overallTimeWatched": 0, "timesWatched": 0,
                  "flaggedWatched": 0, "duration": 0, "video_id": None, "watched": None, "noNotif": False},
    }


class Stremio:
    def __init__(self, home: str, runtime: str, settings: str):
        self.home_dir = home
        self.dirs = [home, runtime, settings]
        self.config = os.path.join(settings, "stremio.json")
        self.cache = os.path.join(runtime, "stremio.json")
        self.lists = os.path.join(runtime, "stremio-entdecken.json")
        self.titles = os.path.join(runtime, "stremio-titel.json")
        self.played = os.path.join(runtime, "stremio-gesehen.json")
        self.results = os.path.join(runtime, "stremio")
        self.job = os.path.join(runtime, "stremio-auftrag.json")
        self.writing = threading.RLock()
        self.found: dict[tuple[str, str], tuple[float, list[dict]]] = {}

    def _auth(self) -> str | None:
        return _read(self.config, {}).get("authKey")

    def _addons(self, refresh: bool = False) -> list[dict]:
        cfg = _read(self.config, {})
        if not cfg.get("authKey"):
            return []
        if not refresh and cfg.get("addons"):
            return cfg["addons"]
        res = _api("addonCollectionGet", {"type": "AddonCollectionGet", "authKey": cfg["authKey"], "update": True})
        cfg["addons"] = [
            {"url": _base_url(a["transportUrl"]), "manifest": _dict(a.get("manifest"))}
            for a in _list(_dict(res).get("addons"))
            if isinstance(a, dict) and _url(a.get("transportUrl"))
        ]
        _write(self.config, cfg)
        return cfg["addons"]

    def setup(self, email: str | None = None, password: str | None = None, logout: bool = False, refresh: bool = False) -> dict:
        """Anmelden, Abmelden, Addons neu laden oder aktuellen Stand melden. Passwort und AuthKey bleiben geheim."""
        if logout:
            # Was hier gesehen wurde, gehört zu diesem Konto und darf nicht ins nächste wandern.
            for path in (self.config, self.cache, self.lists, self.titles, self.job):
                if os.path.exists(path):
                    os.remove(path)
            shutil.rmtree(self.results, ignore_errors=True)
            self.found.clear()
            return {"set": False, "email": "", "addons": 0}
        if email is not None and password is not None:
            mail = email.strip()
            if not mail or not password:
                raise Fehler("Bitte E-Mail und Passwort angeben.")
            res = _dict(_api("login", {"type": "Auth", "email": mail, "password": password}))
            if not res.get("authKey"):
                raise Fehler("Anmeldung bei Stremio fehlgeschlagen.")
            user = _text(_dict(res.get("user")).get("email"), 200) or mail
            _write(self.config, {"email": user, "authKey": res["authKey"], "addons": []})
            return {"set": True, "email": user, "addons": len(self._addons(refresh=True))}
        cfg = _read(self.config, {})
        if not cfg.get("authKey"):
            return {"set": False, "email": "", "addons": 0}
        return {"set": True, "email": cfg.get("email", ""), "addons": len(self._addons(refresh=refresh))}

    # ---- Schaustand ----

    def _result_path(self, video_id: str) -> str:
        return os.path.join(self.results, f"{_safe(video_id)}.json")

    def _local(self) -> list[tuple[str, dict, float]]:
        """Was Player und „Gesehen“ hier aufgeschrieben haben, je mit dem Zeitpunkt."""
        out = []
        for entry in list(os.scandir(self.results)) if os.path.isdir(self.results) else []:
            if not entry.name.endswith(".json"):
                continue
            stand = _read(entry.path, {})
            if stand.get("id") and stand.get("videoId") and (stand.get("cleared") or stand.get("marked") or (stand.get("duration") and stand.get("position", 0) >= LOOKED_S)):
                out.append((entry.path, stand, entry.stat().st_mtime))
        return out

    def stands(self, cloud: list | None = None) -> list[dict]:
        """Wie weit was gesehen ist, hier und auf anderen Geräten, zuletzt gesehenes zuerst."""
        if cloud is None:
            cloud = _read(self.cache, {}).get("cloud", [])
        merged: dict[str, dict] = {}
        for _, stand, mtime in self._local():
            merged[stand["videoId"]] = {
                "id": stand["id"], "videoId": stand["videoId"], "last": int(mtime), "cleared": bool(stand.get("cleared")),
                "position": stand["position"], "duration": stand["duration"],
                "seen": not stand.get("cleared") and (bool(stand.get("marked")) or stand["position"] >= stand["duration"] * SEEN),
            }
        for raw in cloud:
            raw = _dict(raw)
            state = _dict(raw.get("state"))
            item_id, kind = _text(raw.get("_id"), 200), raw.get("type")
            if not item_id or kind not in KINDS:
                continue
            video_id = _text(state.get("video_id"), 200) or item_id
            dur, off = _int(state.get("duration")) / 1000, _int(state.get("timeOffset")) / 1000
            if off >= LOOKED_S and dur:
                seen = off >= dur * SEEN
            # Stremio merkt sich so die nächste Folge, die noch nicht angefangen ist.
            elif kind == "series" and _int(state.get("timeOffset")) == 1:
                off, seen = 0, False
            elif kind == "movie" and not off and _int(state.get("timesWatched")):
                seen = True
            else:
                continue
            last = _iso_ts(state.get("lastWatched") or raw.get("_mtime"))
            known = merged.get(video_id)
            if not known or known["last"] < last:
                merged[video_id] = {"id": item_id, "videoId": video_id, "last": last, "cleared": False, "position": off, "duration": dur, "seen": seen}
        return sorted(({k: v for k, v in s.items() if k != "cleared"} for s in merged.values() if not s["cleared"]), key=lambda s: -s["last"])

    def _item(self, auth: str, item_id: str) -> dict | None:
        """Der Eintrag, wie er jetzt im Konto steht; ist das nicht zu erfahren, ein Fehler."""
        res = _api("datastoreGet", {"type": "DatastoreGet", "authKey": auth, "collection": "libraryItem", "ids": [item_id], "all": False})
        if not isinstance(res, list):
            raise Fehler("Stremios Antwort ist unverständlich.")
        found = next((x for x in res if isinstance(x, dict) and x.get("_id") == item_id), None)
        if res and not found:
            raise Fehler("Stremios Antwort ist unverständlich.")
        return found

    def _put(self, auth: str, item: dict):
        _api("datastorePut", {"type": "DatastorePut", "authKey": auth, "collection": "libraryItem", "changes": [item]})
        known = _read(self.cache, {})
        known["cloud"] = [x for x in known.get("cloud", []) if x.get("_id") != item["_id"]] + [item]
        _write(self.cache, known)

    def _next_video(self, item_id: str, video_id: str) -> str | None:
        videos = _read(self.titles, {}).get(item_id, {}).get("videos") or []
        at = videos.index(video_id) if video_id in videos else len(videos)
        return videos[at + 1] if at + 1 < len(videos) else None

    def _report(self, auth: str, stand: dict, mtime: float):
        """Trägt einen Stand in Stremios Eintrag ein; alle übrigen Felder bleiben, wie sie sind."""
        item_id, video_id, series = stand["id"], stand["videoId"], stand.get("kind") == "series"
        item = self._item(auth, item_id)
        marked = stand.get("marked") or stand.get("cleared")
        if item is None:
            if marked or not stand.get("title"):
                return
            item = _new_item(stand, _iso(mtime), temp=True)
        state = dict(_dict(item.get("state")))
        # Inzwischen auf einem anderen Gerät weitergeschaut: Das gilt.
        if _iso_ts(state.get("lastWatched")) > mtime:
            return
        same = state.get("video_id") == video_id
        seen = not stand.get("cleared") and (bool(stand.get("marked")) or stand["position"] >= stand["duration"] * SEEN)
        if marked and series:
            # Einzelne Folgen stehen bei Stremio in einem Bitfeld; geändert wird nur die angefangene.
            if not same:
                return
            state["timeOffset"] = 0
        elif marked:
            state.update(timeOffset=0, video_id=video_id, timesWatched=max(1, _int(state.get("timesWatched"))) if seen else 0, flaggedWatched=int(seen))
        else:
            if not same:
                state["flaggedWatched"] = 0
            state.update(video_id=video_id, duration=int(stand["duration"] * 1000), timeOffset=int(min(stand["position"], stand["duration"]) * 1000))
            if seen:
                if not state.get("flaggedWatched"):
                    state.update(timesWatched=_int(state.get("timesWatched")) + 1, flaggedWatched=1)
                state["timeOffset"] = 0
        if seen and series and (after := self._next_video(item_id, video_id)):
            state.update(video_id=after, timeOffset=1, flaggedWatched=0)
        state["lastWatched"] = _iso(mtime)
        self._put(auth, {**item, "state": state, "_mtime": _iso(time.time())})

    def _deliver(self):
        """Meldet Stremio, was noch nicht gemeldet ist; was nicht ankommt, wartet auf das nächste Mal."""
        auth = self._auth()
        if not auth:
            return
        with self.writing:
            failed = 0
            for path, stand, mtime in sorted(self._local(), key=lambda x: x[2]):
                # Ohne Netz nicht jeden einzeln abwarten; ein abgelehnter soll die übrigen aber nicht aufhalten.
                if stand.get("sent") or failed > 1:
                    continue
                try:
                    self._report(auth, stand, mtime)
                except Fehler as e:
                    _log("Stand nicht gemeldet:", e)
                    failed += 1
                    continue
                _write(path, {**stand, "sent": True})
                # Der Zeitpunkt der Datei sagt, wann geschaut wurde.
                os.utime(path, (mtime, mtime))

    def mark(self, kind: str, item_id: str, video_id: str, seen: bool) -> dict:
        """Als gesehen merken oder vergessen, wie weit es war."""
        if kind not in KINDS:
            raise Fehler("Unbekannter Typ.")
        with self.writing:
            path = self._result_path(video_id)
            old = _read(path, {})
            length = old.get("duration") or LOOKED_S
            meta = self._meta(kind, item_id, video_id)
            _write(path, {**meta, "position": length if seen else 0, "duration": length, "subtitle": old.get("subtitle"), "marked": bool(seen), "cleared": not seen})
        self._deliver()
        return self.home(True)

    # ---- Regal ----

    def _meta(self, kind: str, item_id: str, video_id: str) -> dict:
        """Was beim Stand mitgeschrieben wird, damit er sich auch ohne Liste zeigen und melden lässt."""
        known = _read(self.titles, {}).get(item_id, {})
        return {"id": item_id, "videoId": video_id, "kind": kind, **{k: known.get(k) for k in ("title", "year", "poster", "backdrop")}}

    def _remember(self, item_id: str, meta: dict):
        with self.writing:
            known = _read(self.titles, {})
            known[item_id] = {**known.pop(item_id, {}), **meta}
            while len(known) > 600:
                del known[next(iter(known))]
            _write(self.titles, known)

    def _learn(self, norm: dict, seasons: list[dict]):
        """Merkt sich, was Stremios Bibliothek selbst nicht speichert: Jahr, Genres, Hintergrund und die Folgen."""
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        aired = [e["videoId"] for s in seasons if s["season"] for e in s["episodes"] if not e["airDate"] or e["airDate"] <= today]
        self._remember(norm["id"], {**{k: norm[k] for k in ("kind", "title", "year", "poster", "backdrop", "genres", "runtime")}, **({"videos": aired} if aired else {})})

    def _learn_library(self, cloud: list):
        """Holt einmal je Titel bei Cinemeta, was für die Kacheln fehlt; je Aktualisierung höchstens 40."""
        known = _read(self.titles, {})
        missing = [m for raw in cloud if (m := _normalize_meta(raw)) and m["id"].startswith("tt") and "genres" not in known.get(m["id"], {})
                   and (not _dict(raw).get("removed") or _dict(raw).get("temp"))][:40]

        def fetch(m: dict) -> dict:
            try:
                return _dict(_http_json(f"{CINEMETA}/meta/{m['kind']}/{urllib.parse.quote(m['id'], safe='')}.json", timeout=8).get("meta"))
            except Netz as e:
                _log("Einzelheiten", m["kind"], e)
                return {}

        with ThreadPoolExecutor(max_workers=8) as pool:
            for m, meta in zip(missing, pool.map(fetch, missing)):
                norm = meta and _normalize_meta({**meta, "id": m["id"]}, m["kind"])
                if norm:
                    self._learn({**norm, "poster": m["poster"] or norm["poster"]}, _seasons(meta) if m["kind"] == "series" else [])

    def _watching(self, kind: str, newest: dict | None) -> int:
        """Wann zuletzt, wenn man noch darin steckt: angefangen, oder eine Serie, die noch Folgen hat."""
        if not newest:
            return 0
        if not newest["seen"]:
            return newest["last"]
        if kind != "series":
            return 0
        videos = _read(self.titles, {}).get(newest["id"], {}).get("videos")
        return 0 if videos and videos[-1] == newest["videoId"] else newest["last"]

    def _library(self, cloud: list, stands: list[dict]) -> list[dict]:
        """Die Bibliothek und alles Angefangene, auch was nicht darin steht."""
        newest: dict[str, dict] = {}
        for s in stands:
            newest.setdefault(s["id"], s)
        out, known = [], set()
        learned = _read(self.titles, {})
        for raw in cloud:
            raw = _dict(raw)
            meta = _normalize_meta(raw)
            if not meta:
                continue
            known.add(meta["id"])
            meta.update({k: v for k, v in learned.get(meta["id"], {}).items() if k in ("year", "backdrop", "genres", "runtime") and v and not meta[k]})
            kept = not raw.get("removed") and not raw.get("temp")
            watching = self._watching(meta["kind"], newest.get(meta["id"]))
            # Wer etwas entfernt hat, will es auch nicht angefangen sehen.
            if kept or (watching and (raw.get("temp") or not raw.get("removed"))):
                out.append({**meta, "inLibrary": kept, "added": _iso_ts(raw.get("_ctime") or raw.get("_mtime")), "watching": watching})
        for _, stand, mtime in self._local():
            item_id = stand["id"]
            watching = self._watching(stand.get("kind"), newest.get(item_id))
            meta = _normalize_meta({"id": item_id, "type": stand.get("kind"), "name": stand.get("title"), "year": stand.get("year"),
                                    "poster": stand.get("poster"), "background": stand.get("backdrop")})
            if watching and meta and stand.get("title") and item_id not in known:
                known.add(item_id)
                meta.update({k: v for k, v in learned.get(item_id, {}).items() if k in ("year", "backdrop", "genres", "runtime") and v and not meta[k]})
                out.append({**meta, "inLibrary": False, "added": int(mtime), "watching": watching})
        return out

    def _fresh_episodes(self, cloud: list) -> list[dict]:
        """Je Serie, die man schaut oder in der Bibliothek hat, die neueste Folge, wenn sie frisch ist. Ob gesehen, prüft `home`."""
        ids = [i for raw in cloud if (i := _text(_dict(raw).get("_id"), 200)) and raw.get("type") == "series" and re.fullmatch(r"tt\d+", i)
               and (not raw.get("removed") or raw.get("temp"))]
        now = datetime.now(timezone.utc)
        today, oldest = now.strftime("%Y-%m-%d"), _iso(now.timestamp() - FRESH_DAYS * 86400)[:10]
        out = []
        for at in range(0, len(ids), 60):
            try:
                body = _http_json(f"{CINEMETA}/catalog/series/last-videos/lastVideosIds={','.join(ids[at:at + 60])}.json", timeout=12)
            except Netz as e:
                _log("Neue Folgen", e)
                continue
            for meta in map(_dict, _list(body.get("metasDetailed"))):
                norm = _normalize_meta({**meta, "id": meta.get("id") or meta.get("imdb_id")}, "series")
                aired = [e for x in _seasons(meta) if x["season"] for e in x["episodes"] if e["airDate"] and e["airDate"] <= today]
                if norm:
                    self._extend(norm["id"], [e["videoId"] for e in aired])
                newest = max(aired, key=lambda e: (e["airDate"], e["season"], e["episode"]), default=None)
                if norm and newest and newest["airDate"] >= oldest:
                    out.append({**norm, "fresh": {k: newest[k] for k in ("season", "episode", "videoId", "title", "airDate")}})
        return sorted(out, key=lambda t: t["fresh"]["airDate"], reverse=True)

    def _extend(self, item_id: str, aired: list[str]):
        """Hängt neue Folgen an die gemerkten an; sonst gälte eine Serie mit neuer Staffel weiter als zu Ende geschaut."""
        videos = _read(self.titles, {}).get(item_id, {}).get("videos")
        added = [v for v in aired if v not in videos] if videos else []
        if added:
            self._remember(item_id, {"videos": [*videos, *added]})

    def _providers(self, addons: list[dict]) -> list[tuple[str, str, str, str]]:
        """Benannte Listen der Addons, etwa Netflix: Kennung, Name, Art und Adresse. Filme und Serien einer Liste gehören zusammen."""
        out, names = [], {}
        for addon in addons:
            if addon["url"] == CINEMETA or "cinemeta" in str(_dict(addon.get("manifest")).get("id")):
                continue
            for kind in KINDS:
                for cat, base in _catalogs(addon, kind):
                    # Ohne eigenen Namen ist es die einzige Liste eines Addons und keine Auswahl nach Anbieter.
                    name = " ".join((_text(cat.get("name"), 40) or "").split())
                    if not name or any(isinstance(e, dict) and e.get("isRequired") for e in _list(cat.get("extra"))) or _list(cat.get("extraRequired")):
                        continue
                    key = names.setdefault((addon["url"], name), f"liste-{len(names)}")
                    out.append((key, name, kind, f"{base}.json"))
        allowed = {f"liste-{i}" for i in range(ROWS_MAX)}
        return [x for x in out if x[0] in allowed]

    def discover(self, cached: bool) -> dict:
        """Was es sonst noch gibt: je Anbieter und beliebt überall, die Titel nur einmal und in den Reihen ihre Nummern."""
        if not self._auth():
            return {"rows": [], "titles": []}
        known = _read(self.lists, {})
        age = time.time() - known.get("at", 0)
        if cached or (known.get("rows") and 0 <= age < DISCOVER_S):
            return {"rows": known.get("rows", []), "titles": known.get("titles", [])}
        year = datetime.now().year
        providers = self._providers(self._addons())
        jobs = [*providers, *(("beliebt", "Beliebt", kind, f"{CINEMETA}/catalog/{kind}/top.json") for kind in KINDS)]
        if not providers:
            jobs += [("neu", "Neu", kind, f"{CINEMETA}/catalog/{kind}/year/genre={year}.json") for kind in KINDS]

        def fetch(job: tuple[str, str, str, str]) -> list:
            try:
                return _list(_http_json(job[3], timeout=15).get("metas"))[:200]
            except Netz as e:
                _log("Liste", job[1], job[2], e)
                return []

        titles: list[dict] = []
        numbers: dict[tuple[str, str], int] = {}
        rows: dict[str, dict] = {}
        with ThreadPoolExecutor(max_workers=6) as pool:
            for (key, name, kind, _), metas in zip(jobs, pool.map(fetch, jobs)):
                row = rows.setdefault(key, {"id": key, "title": name, "movie": [], "series": []})
                for raw in metas:
                    norm = _normalize_meta(raw, kind)
                    if not norm:
                        continue
                    at = numbers.setdefault((norm["kind"], norm["id"]), len(titles))
                    if at == len(titles):
                        titles.append({**norm, "overview": (norm["overview"] or "")[:600] or None})
                    if at not in row[norm["kind"]]:
                        row[norm["kind"]].append(at)
        filled = [r for r in rows.values() if r["movie"] or r["series"]]
        if not filled:
            if known.get("rows"):
                return {"rows": known["rows"], "titles": known["titles"]}
            raise Fehler("Die Listen konnten nicht geladen werden.")
        # Fehlte unterwegs eine Liste, gilt der Rest nur bis zum nächsten Mal.
        with self.writing:
            _write(self.lists, {"at": time.time() if len(filled) == len(rows) else 0, "rows": filled, "titles": titles})
        return {"rows": filled, "titles": titles}

    def _metas(self, jobs: list[tuple[str, str]], per_catalog: int) -> dict[str, list[dict]]:
        def fetch(item: tuple[str, str]) -> tuple[str, list]:
            kind, url = item
            try:
                return kind, _list(_http_json(url, timeout=12).get("metas"))[:per_catalog]
            except Netz as e:
                _log("Katalog", kind, e)
                return kind, []

        out: dict[str, dict[str, dict]] = {kind: {} for kind in KINDS}
        with ThreadPoolExecutor(max_workers=6) as pool:
            for kind, metas in pool.map(fetch, jobs):
                for raw in metas:
                    norm = _normalize_meta(raw, kind)
                    if norm:
                        out[norm["kind"]].setdefault(norm["id"], norm)
        return {kind: list(found.values()) for kind, found in out.items()}

    def home(self, cached: bool) -> dict:
        auth = self._auth()
        if not auth:
            return {"set": False, "library": [], "fresh": [], "stands": []}
        error = None
        if not cached:
            try:
                self._deliver()
                self._addons()
                res = _api("datastoreGet", {"type": "DatastoreGet", "authKey": auth, "collection": "libraryItem", "ids": [], "all": True})
                cloud = [x for x in _list(res) if isinstance(x, dict)]
                self._learn_library(cloud)
                fresh = self._fresh_episodes(cloud)
                with self.writing:
                    _write(self.cache, {"fresh": fresh, "cloud": cloud})
            except Fehler as e:
                error = str(e)
        known = _read(self.cache, {})
        stands = self.stands(known.get("cloud", []))
        seen = {s["videoId"] for s in stands if s["seen"]}
        fresh = [t for t in known.get("fresh", []) if t["fresh"].get("videoId") not in seen]
        answer = {"set": True, "library": self._library(known.get("cloud", []), stands), "fresh": fresh, "stands": stands}
        return {**answer, "error": error} if error else answer

    def sync(self) -> dict:
        """Nach dem Schauen: melden, was war, und den Stand zeigen."""
        self._deliver()
        return self.home(True)

    def search(self, text: str) -> list[dict]:
        query = text.strip()
        if not query or not self._auth():
            return []
        encoded = urllib.parse.quote(query, safe="")
        jobs: list[tuple[str, str]] = []
        for kind in KINDS:
            for addon in self._addons():
                base = next((base for cat, base in _catalogs(addon, kind) if "search" in _list(cat.get("extraSupported"))
                             or any(isinstance(e, dict) and e.get("name") == "search" for e in _list(cat.get("extra")))), None)
                if base:
                    jobs.append((kind, f"{base}/search={encoded}.json"))
        # Je Art mindestens eine Quelle, höchstens drei.
        chosen = []
        for kind in KINDS:
            urls = list(dict.fromkeys(url for k, url in jobs if k == kind))[:3]
            chosen += [(kind, url) for url in urls or [f"{CINEMETA}/catalog/{kind}/top/search={encoded}.json"]]
        found = self._metas(chosen, 20)
        return (found["movie"] + found["series"])[:40]

    # ---- Seite eines Titels ----

    def _find_meta(self, kind: str, item_id: str) -> dict:
        candidates = [a["url"] for a in self._addons() if _supports(_dict(a.get("manifest")), "meta", kind, item_id)]
        for base in dict.fromkeys([*candidates, CINEMETA]):
            try:
                meta = _dict(_http_json(f"{base}/meta/{kind}/{urllib.parse.quote(item_id, safe='')}.json", timeout=12).get("meta"))
            except Netz as e:
                _log("Einzelheiten", kind, e)
                continue
            if meta:
                return meta
        return {}

    def details(self, kind: str, item_id: str) -> dict:
        if kind not in KINDS:
            raise Fehler("Unbekannter Typ.")
        meta = self._find_meta(kind, item_id)
        norm = _normalize_meta({**meta, "id": item_id}, kind) if meta else None
        if not norm:
            raise Fehler("Einzelheiten konnten nicht geladen werden.")
        seasons = _seasons(meta) if kind == "series" else []
        self._learn(norm, seasons)
        item = next((x for x in _read(self.cache, {}).get("cloud", []) if x.get("_id") == item_id), {})
        return {
            **norm,
            "inLibrary": bool(item) and not item.get("removed") and not item.get("temp"),
            "trailer": _trailer(meta),
            **({"seasons": seasons} if kind == "series" else {}),
        }

    def _streams(self, kind: str, video_id: str) -> list[dict]:
        """Alle direkten Quellen samt Adressen, die beste zuerst; kurz gemerkt, nur im Speicher."""
        if kind not in KINDS:
            raise Fehler("Unbekannter Typ.")
        at, known = self.found.get((kind, video_id), (0.0, []))
        if known and time.monotonic() - at < STREAMS_S:
            return known
        addons = [a for a in self._addons() if _supports(_dict(a.get("manifest")), "stream", kind, video_id)]
        if not addons:
            raise Fehler("Kein Stremio-Addon liefert dafür Quellen.")

        def fetch(addon: dict) -> list[dict]:
            name = _text(_dict(addon.get("manifest")).get("name"), 100) or "Addon"
            try:
                body = _http_json(f"{addon['url']}/stream/{kind}/{urllib.parse.quote(video_id, safe='')}.json")
            except Netz as e:
                _log("Quellen von", name, e)
                return []
            return [info for raw in _list(body.get("streams")) if (info := _stream_info(raw, name))]

        with ThreadPoolExecutor(max_workers=min(6, len(addons))) as pool:
            found = {item["id"]: item for batch in pool.map(fetch, addons) for item in batch}
        out = sorted(found.values(), key=lambda s: -s["score"])[:30]
        self.found[kind, video_id] = (time.monotonic(), out)
        return out

    def streams(self, kind: str, video_id: str) -> list[dict]:
        """Wie `_streams`, aber ohne Adressen und Kopfzeilen: Die verlassen diesen Prozess nicht."""
        return [{k: v for k, v in s.items() if k not in ("url", "headers", "score", "file", "group")} for s in self._streams(kind, video_id)]

    def _subtitles(self, kind: str, video_id: str, file: str) -> list[dict]:
        """`file`: Dateiname der Quelle. Untertitel zur selben Fassung kommen zuerst: Nur bei ihnen stimmen die Zeiten sicher."""
        addons = [a for a in self._addons() if _supports(_dict(a.get("manifest")), "subtitles", kind, video_id)]
        if not addons:
            return []

        def fetch(addon: dict) -> list:
            try:
                return _list(_http_json(f"{addon['url']}/subtitles/{kind}/{urllib.parse.quote(video_id, safe='')}.json", timeout=SUB_TIMEOUT_S).get("subtitles"))
            except Netz:
                return []

        found: dict[str, dict] = {}
        with ThreadPoolExecutor(max_workers=min(4, len(addons))) as pool:
            for s in (_dict(s) for batch in pool.map(fetch, addons) for s in batch):
                url, language = _url(s.get("url")), SUB_LANGS.get(str(s.get("lang") or "").lower())
                if url and language:
                    found.setdefault(url, {"language": language, "url": url, **_subtitle_info(s, file)})
        out, names = [], {}
        for s in sorted(found.values(), key=lambda s: -s.pop("score")):
            of_language = names.setdefault(s["language"], {})
            if sum(of_language.values()) == SUBS_MAX:
                continue
            title = s["title"]
            of_language[title] = of_language.get(title, 0) + 1
            out.append({**s, "title": f"{title} ({of_language[title]})" if of_language[title] > 1 else title})
        return out

    def set_library(self, kind: str, item_id: str, add: bool) -> dict:
        auth = self._auth()
        if not auth:
            raise Fehler("Stremio ist nicht angemeldet.")
        if kind not in KINDS:
            raise Fehler("Unbekannter Typ.")
        with self.writing:
            # Ohne den aktuellen Eintrag ginge sein Schaustand verloren: dann lieber gar nichts schreiben.
            item = self._item(auth, item_id)
            now = _iso(time.time())
            if item:
                self._put(auth, {**item, "removed": not add, "temp": False, "_mtime": now})
            elif add:
                meta = self._meta(kind, item_id, item_id)
                if not meta.get("title"):
                    raise Fehler("Zu diesem Titel fehlen die Angaben.")
                self._put(auth, _new_item(meta, now, temp=False))
        return self.home(True)

    # ---- Abspielen ----

    def _start(self, item_id: str, argument: str) -> dict:
        known = _read(self.titles, {}).get(item_id, {})
        # Heimspiel lädt die Startbilder selbst; alles andere als https läse es als Datei.
        poster, backdrop = (known.get(k) if str(known.get(k)).startswith("https://") else None for k in ("poster", "backdrop"))
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "film.py")
        return {
            "job": {"argv": ["/usr/bin/python3", script, argument], "env": {}, "cwd": self.home_dir, "key": f"stremio:{item_id}", "played": self.played},
            "art": {"cover": poster, "hero": backdrop or poster},
        }

    def job_for(self, kind: str, item_id: str, video_id: str, chosen: dict, name: str, again: bool = False) -> dict:
        """Auftrag für film.py mit dieser Quelle."""
        result = self._result_path(video_id)
        resume = next((s for s in self.stands() if s["videoId"] == video_id and not s["seen"]), None)
        os.makedirs(self.results, exist_ok=True)
        return {
            "url": chosen["url"],
            "headers": chosen["headers"],
            "private": True,
            "title": name,
            "result": result,
            "meta": self._meta(kind, item_id, video_id),
            "start": 0 if again or not resume else max(0, resume["position"] - 3),
            "subtitle": _read(result, {}).get("subtitle"),
            "subtitles": self._subtitles(kind, video_id, chosen["file"]),
            **({"series": {"source": "stremio", "dirs": self.dirs, "args": [item_id, video_id],
                           "like": {k: chosen[k] for k in ("group", "addon", "resolution")}}} if kind == "series" else {}),
        }

    def around(self, item_id: str, video_id: str) -> dict | None:
        """Welche Folge das ist und welche danach kommt."""
        meta = self._find_meta("series", item_id)
        episodes = [e for s in _seasons(meta) for e in s["episodes"]]
        at = next((i for i, e in enumerate(episodes) if e["videoId"] == video_id), -1)
        if at < 0:
            return None
        after = following(episodes, at, datetime.now(timezone.utc).strftime("%Y-%m-%d"))
        title = _text(meta.get("name"), 300) or ""
        return {
            "imdb": item_id, "season": episodes[at]["season"], "episode": episodes[at]["episode"],
            "next": {"name": play_name(title, after["season"], after["episode"], after["title"]), "args": [item_id, after["videoId"]]} if after else None,
        }

    def next_job(self, item_id: str, video_id: str, name: str, like: dict) -> dict:
        """Dieselbe Fassung wie eben, sonst dasselbe Addon in derselben Schärfe, sonst die beste."""
        found = self._streams("series", video_id)
        if not found:
            raise Fehler("Keine direkte Real-Debrid-/HTTP-Quelle gefunden.")
        chosen = min(found, key=lambda s: (not like["group"] or s["group"] != like["group"], (s["addon"], s["resolution"]) != (like["addon"], like["resolution"])))
        return self.job_for("series", item_id, video_id, chosen, name)

    def launch(self, kind: str, item_id: str, video_id: str, stream: str | None, name: str, again: bool = False) -> dict:
        """`stream`: Kennung der gewählten Quelle, ohne Angabe die beste."""
        found = self._streams(kind, video_id)
        chosen = next((s for s in found if stream in (None, s["id"])), None)
        if not chosen:
            raise Fehler("Diese Quelle gibt es nicht mehr." if found else "Keine direkte Real-Debrid-/HTTP-Quelle gefunden.")
        _write(self.job, self.job_for(kind, item_id, video_id, chosen, name, again))
        return self._start(item_id, self.job)

    def trailer(self, item_id: str, name: str, url: str) -> dict:
        if not TRAILER.fullmatch(url):
            raise Fehler("Diesen Trailer kann Heimspiel nicht abspielen.")
        return self._start(item_id, json.dumps({"url": url, "title": name, "start": 0, "options": ["--ytdl-format=bv*[height<=1440]+ba/b"]}))
