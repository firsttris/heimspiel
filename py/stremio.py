"""Filme und Serien aus Stremio (mit Real-Debrid / HTTP-Streams): Bibliothek, Kataloge, Suche, Quellen und Start für film.py."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

from konsolen import Fehler

API = "https://api.strem.io/api"
CINEMETA = "https://v3-cinemeta.strem.io"
TIMEOUT_S = 15
SUB_TIMEOUT_S = 6
SEEN = 0.93
LOOKED_S = 60
KINDS = ("movie", "series")
USER_AGENT = "Heimspiel/1.0"
SUB_LANGS = {"de", "deu", "ger", "en", "eng"}

GERMAN_RE = re.compile(r"(🇩🇪|\b(?:german|deutsch|ger|deu|dl|multi)\b)", re.I)
RES_RE = re.compile(r"\b(2160p|4k|uhd|1080p|720p|480p)\b", re.I)
HDR_RE = re.compile(r"\b(dv|dolby\s*vision|hdr10\+?|hdr)\b", re.I)
SIZE_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*(gb|mb|gib|mib)\b", re.I)
CACHED_RE = re.compile(r"(⚡|\[rd\+\]|rd\+|cached)", re.I)


def _read(path: str, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _write(path: str, value, mode: int = 0o644):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(os.open(path + ".neu", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, mode), "w", encoding="utf-8") as f:
        json.dump(value, f, ensure_ascii=False)
    os.replace(path + ".neu", path)


def _safe(key: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]", "_", key)


def _http_json(url: str, payload: dict | None = None, timeout: int = TIMEOUT_S):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"User-Agent": USER_AGENT, **({"Content-Type": "application/json"} if data is not None else {})}
    req = urllib.request.Request(url, data=data, headers=headers, method="POST" if data is not None else "GET")
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def _api(endpoint: str, payload: dict):
    try:
        body = _http_json(f"{API}/{endpoint}", payload)
    except urllib.error.HTTPError as e:
        print("stremio", endpoint, e, file=sys.stderr, flush=True)
        raise Fehler(f"Stremio meldet einen Fehler ({e.code}).") from e
    except (OSError, ValueError) as e:
        print("stremio", endpoint, e, file=sys.stderr, flush=True)
        raise Fehler("Stremio antwortet nicht. Besteht eine Internetverbindung?") from e
    if isinstance(body, dict) and body.get("error"):
        msg = body["error"].get("message") if isinstance(body["error"], dict) else str(body["error"])
        raise Fehler(msg or "Stremio hat die Anfrage abgelehnt.")
    return body.get("result") if isinstance(body, dict) else body


def _base_url(transport: str) -> str:
    url = transport.strip()
    if url.endswith("/manifest.json"):
        url = url[:-len("/manifest.json")]
    return url.rstrip("/")


def _supports(manifest: dict, resource: str, kind: str, item_id: str | None = None) -> bool:
    default_types = manifest.get("types") or []
    default_prefixes = manifest.get("idPrefixes")
    for entry in manifest.get("resources") or []:
        if isinstance(entry, str):
            if entry != resource:
                continue
            types, prefixes = default_types, default_prefixes
        elif isinstance(entry, dict) and entry.get("name") == resource:
            types = entry.get("types") or default_types
            prefixes = entry.get("idPrefixes", default_prefixes)
        else:
            continue
        if kind not in types:
            continue
        if item_id and prefixes and not any(item_id.startswith(p) for p in prefixes):
            continue
        return True
    return False


def _year(value) -> int | None:
    m = re.search(r"\b(19\d{2}|20\d{2})\b", str(value or ""))
    return int(m.group(1)) if m else None


def _runtime(value) -> int | None:
    m = re.search(r"\d+", str(value or ""))
    return int(m.group(0)) if m else None


def _iso_ts(value: str | None) -> int:
    if not value:
        return 0
    try:
        return int(datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp())
    except ValueError:
        return 0


def _normalize_meta(raw: dict, kind: str | None = None) -> dict | None:
    item_id = raw.get("id") or raw.get("_id")
    item_kind = raw.get("type") or kind
    if not item_id or item_kind not in KINDS:
        return None
    return {
        "id": str(item_id),
        "kind": item_kind,
        "title": str(raw.get("name") or item_id),
        "year": _year(raw.get("releaseInfo") or raw.get("year")),
        "poster": raw.get("poster") or None,
        "backdrop": raw.get("background") or None,
        "genres": [str(g) for g in (raw.get("genres") or raw.get("genre") or []) if g][:5],
        "runtime": _runtime(raw.get("runtime")),
        "rating": str(raw["imdbRating"]) if raw.get("imdbRating") else None,
        "overview": raw.get("description") or None,
    }


def _stream_info(raw: dict, addon_name: str) -> dict | None:
    url = raw.get("url")
    if not isinstance(url, str) or not (url.startswith("http://") or url.startswith("https://")):
        return None
    name = str(raw.get("name") or addon_name or "").strip()
    desc = str(raw.get("description") or raw.get("title") or "").strip()
    combined = f"{name}\n{desc}"
    res_match = RES_RE.search(combined)
    res_raw = (res_match.group(1).upper() if res_match else "")
    resolution = "4K" if res_raw in ("2160P", "4K", "UHD") else res_raw.lower() if res_raw else ""
    hdr_match = HDR_RE.search(combined)
    hdr_raw = hdr_match.group(1).upper() if hdr_match else ""
    hdr = "Dolby Vision" if "DV" in hdr_raw or "DOLBY" in hdr_raw else hdr_raw
    size_match = SIZE_RE.search(combined)
    size_gb = None
    size_text = ""
    if size_match:
        num = float(size_match.group(1).replace(",", "."))
        unit = size_match.group(2).lower()
        size_gb = num if unit.startswith("g") else num / 1024
        size_text = f"{size_gb:.1f} GB".replace(".", ",") if size_gb >= 1 else f"{int(num)} MB"
    german = bool(GERMAN_RE.search(combined))
    cached = bool(CACHED_RE.search(combined))
    hints = raw.get("behaviorHints") if isinstance(raw.get("behaviorHints"), dict) else {}
    proxy = hints.get("proxyHeaders") if isinstance(hints.get("proxyHeaders"), dict) else {}
    req_headers = proxy.get("request") if isinstance(proxy.get("request"), dict) else {}
    headers = {str(k): str(v) for k, v in req_headers.items() if k and v}
    res_score = {"4K": 40, "1080p": 30, "720p": 20, "480p": 10}.get(resolution, 15)
    score = (100 if cached else 0) + (50 if german else 0) + res_score + (5 if hdr else 0)
    first_line = next((ln.strip() for ln in desc.splitlines() if ln.strip()), "")
    label = "  ·  ".join(filter(None, (resolution, hdr, "DE" if german else "", size_text, addon_name))) or name or first_line or "Stream"
    return {
        "url": url,
        "addon": addon_name,
        "name": name,
        "description": desc,
        "label": label,
        "resolution": resolution,
        "hdr": hdr,
        "size": size_text,
        "german": german,
        "cached": cached,
        "headers": headers,
        "score": score,
    }


class Stremio:
    def __init__(self, home: str, runtime: str, settings: str):
        self.home = home
        self.config = os.path.join(settings, "stremio.json")
        self.cache = os.path.join(runtime, "stremio.json")
        self.played = os.path.join(runtime, "stremio-gesehen.json")
        self.results = os.path.join(runtime, "stremio")

    def _cfg(self) -> dict:
        return _read(self.config, {})

    def _addons(self, refresh: bool = False) -> list[dict]:
        cfg = self._cfg()
        auth_key = cfg.get("authKey")
        if not auth_key:
            return []
        if not refresh and cfg.get("addons"):
            return cfg["addons"]
        res = _api("addonCollectionGet", {"type": "AddonCollectionGet", "authKey": auth_key, "update": True})
        addons = res.get("addons", []) if isinstance(res, dict) else []
        compact = [
            {"url": _base_url(a["transportUrl"]), "manifest": a.get("manifest") or {}}
            for a in addons
            if isinstance(a, dict) and isinstance(a.get("transportUrl"), str) and a["transportUrl"].startswith("http")
        ]
        cfg["addons"] = compact
        _write(self.config, cfg, 0o600)
        return compact

    def setup(self, email: str | None = None, password: str | None = None, logout: bool = False, refresh: bool = False) -> dict:
        """Anmelden, Abmelden, Addons neu laden oder aktuellen Stand melden. Passwort und AuthKey bleiben geheim."""
        if logout:
            if os.path.exists(self.config):
                os.remove(self.config)
            if os.path.exists(self.cache):
                os.remove(self.cache)
            return {"set": False, "email": "", "addons": 0}
        if email is not None and password is not None:
            mail = email.strip()
            if not mail or not password:
                raise Fehler("Bitte E-Mail und Passwort angeben.")
            res = _api("login", {"type": "Auth", "email": mail, "password": password})
            auth_key = res.get("authKey") if isinstance(res, dict) else None
            if not auth_key:
                raise Fehler("Anmeldung bei Stremio fehlgeschlagen.")
            user_email = (res.get("user") or {}).get("email") or mail
            _write(self.config, {"email": user_email, "authKey": auth_key, "addons": []}, 0o600)
            addons = self._addons(refresh=True)
            return {"set": True, "email": user_email, "addons": len(addons)}
        cfg = self._cfg()
        if not cfg.get("authKey"):
            return {"set": False, "email": "", "addons": 0}
        addons = self._addons(refresh=refresh) if refresh or not cfg.get("addons") else cfg.get("addons", [])
        return {"set": True, "email": cfg.get("email", ""), "addons": len(addons)}

    def _result_path(self, video_id: str) -> str:
        return os.path.join(self.results, f"{_safe(video_id)}.json")

    def _local_stands(self) -> dict[str, dict]:
        out: dict[str, dict] = {}
        for entry in os.scandir(self.results) if os.path.isdir(self.results) else []:
            if not entry.name.endswith(".json"):
                continue
            stand = _read(entry.path, {})
            if not stand.get("duration") or stand.get("position", 0) < LOOKED_S:
                continue
            video_id = stand.get("videoId") or entry.name[:-5]
            item_id = stand.get("id") or video_id.split(":", 1)[0]
            out[video_id] = {
                "id": item_id,
                "videoId": video_id,
                "last": int(entry.stat().st_mtime),
                "position": stand["position"],
                "duration": stand["duration"],
                "seen": stand["position"] >= stand["duration"] * SEEN,
            }
        return out

    def stands(self, cloud_items: list[dict] | None = None) -> list[dict]:
        merged = self._local_stands()
        for raw in cloud_items or []:
            item_id = raw.get("_id")
            state = raw.get("state") if isinstance(raw.get("state"), dict) else {}
            dur_ms = state.get("duration") or 0
            off_ms = state.get("timeOffset") or 0
            if not item_id or not dur_ms or off_ms < LOOKED_S * 1000:
                continue
            video_id = state.get("video_id") or item_id
            last = _iso_ts(state.get("lastWatched") or raw.get("_mtime"))
            existing = merged.get(video_id)
            if existing and existing["last"] >= last:
                continue
            pos, dur = off_ms / 1000.0, dur_ms / 1000.0
            merged[video_id] = {
                "id": str(item_id),
                "videoId": str(video_id),
                "last": last,
                "position": pos,
                "duration": dur,
                "seen": pos >= dur * SEEN,
            }
        return sorted(merged.values(), key=lambda s: -s["last"])

    def _fetch_library(self, auth_key: str) -> tuple[list[dict], list[dict]]:
        raw = _api("datastoreGet", {"type": "DatastoreGet", "authKey": auth_key, "collection": "libraryItem", "ids": [], "all": True})
        items = raw if isinstance(raw, list) else []
        library = []
        for entry in items:
            if not isinstance(entry, dict) or entry.get("removed"):
                continue
            norm = _normalize_meta(entry)
            if not norm:
                continue
            norm["inLibrary"] = not entry.get("temp")
            norm["mtime"] = _iso_ts(entry.get("_mtime") or entry.get("_ctime"))
            library.append(norm)
        library.sort(key=lambda x: -x["mtime"])
        return library, items

    def _fetch_catalogs(self, addons: list[dict]) -> dict[str, list[dict]]:
        jobs: list[tuple[str, str]] = []
        for kind in KINDS:
            seen_urls: set[str] = set()
            for addon in addons:
                manifest = addon.get("manifest") or {}
                for cat in manifest.get("catalogs") or []:
                    if cat.get("type") != kind:
                        continue
                    extras = cat.get("extra") or []
                    if any(isinstance(e, dict) and e.get("isRequired") for e in extras):
                        continue
                    url = f"{addon['url']}/catalog/{kind}/{urllib.parse.quote(str(cat['id']))}.json"
                    if url not in seen_urls:
                        seen_urls.add(url)
                        jobs.append((kind, url))
                    if len(seen_urls) >= 3:
                        break
                if len(seen_urls) >= 3:
                    break
            if not seen_urls:
                jobs.append((kind, f"{CINEMETA}/catalog/{kind}/top.json"))

        def fetch(item: tuple[str, str]) -> tuple[str, list[dict]]:
            kind, url = item
            try:
                body = _http_json(url, timeout=12)
                return kind, body.get("metas") or []
            except (OSError, ValueError) as e:
                print("stremio catalog", url, e, file=sys.stderr, flush=True)
                return kind, []

        out: dict[str, list[dict]] = {"movie": [], "series": []}
        seen: dict[str, set[str]] = {"movie": set(), "series": set()}
        with ThreadPoolExecutor(max_workers=6) as pool:
            for kind, metas in pool.map(fetch, jobs):
                for raw in metas:
                    norm = _normalize_meta(raw, kind)
                    if norm and norm["id"] not in seen[kind]:
                        seen[kind].add(norm["id"])
                        out[kind].append(norm)
        return out

    def home(self, cached: bool) -> dict:
        cfg = self._cfg()
        is_set = bool(cfg.get("authKey"))
        known = _read(self.cache, {})
        answer = {"set": is_set, "stands": self.stands(known.get("cloud"))}
        if cached or not is_set:
            return {
                **answer,
                "library": known.get("library", []) if is_set else [],
                "movies": known.get("movies", []) if is_set else [],
                "series": known.get("series", []) if is_set else [],
            }
        try:
            addons = self._addons(refresh=not cfg.get("addons"))
            library, cloud = self._fetch_library(cfg["authKey"])
            catalogs = self._fetch_catalogs(addons)
            fresh = {"library": library, "movies": catalogs["movie"], "series": catalogs["series"], "cloud": cloud}
            _write(self.cache, fresh)
            return {"set": True, "stands": self.stands(cloud), "library": library, "movies": catalogs["movie"], "series": catalogs["series"]}
        except Fehler as e:
            return {
                **answer,
                "library": known.get("library", []),
                "movies": known.get("movies", []),
                "series": known.get("series", []),
                "error": str(e),
            }

    def search(self, text: str) -> list[dict]:
        query = text.strip()
        cfg = self._cfg()
        if not query or not cfg.get("authKey"):
            return []
        addons = self._addons()
        urls: list[tuple[str, str]] = []
        seen_urls: set[str] = set()
        encoded = urllib.parse.quote(query)
        for kind in KINDS:
            for addon in addons:
                for cat in (addon.get("manifest") or {}).get("catalogs") or []:
                    if cat.get("type") != kind:
                        continue
                    extras = cat.get("extra") or []
                    supported = cat.get("extraSupported") or []
                    has_search = "search" in supported or any(isinstance(e, dict) and e.get("name") == "search" for e in extras)
                    if not has_search:
                        continue
                    url = f"{addon['url']}/catalog/{kind}/{urllib.parse.quote(str(cat['id']))}/search={encoded}.json"
                    if url not in seen_urls:
                        seen_urls.add(url)
                        urls.append((kind, url))
                    break
        if not urls:
            urls = [(kind, f"{CINEMETA}/catalog/{kind}/top/search={encoded}.json") for kind in KINDS]

        def fetch(item: tuple[str, str]) -> tuple[str, list[dict]]:
            kind, url = item
            try:
                body = _http_json(url, timeout=10)
                return kind, (body.get("metas") or [])[:20]
            except (OSError, ValueError):
                return kind, []

        out: list[dict] = []
        seen_ids: set[tuple[str, str]] = set()
        with ThreadPoolExecutor(max_workers=6) as pool:
            for kind, metas in pool.map(fetch, urls[:6]):
                for raw in metas:
                    norm = _normalize_meta(raw, kind)
                    key = (norm["kind"], norm["id"]) if norm else None
                    if norm and key not in seen_ids:
                        seen_ids.add(key)
                        out.append(norm)
        return out[:40]

    def details(self, kind: str, item_id: str) -> dict:
        if kind not in KINDS:
            raise Fehler("Unbekannter Typ.")
        addons = self._addons()
        candidates = [a["url"] for a in addons if _supports(a.get("manifest") or {}, "meta", kind, item_id)]
        if CINEMETA not in candidates:
            candidates.append(CINEMETA)
        meta = None
        for base in candidates:
            url = f"{base}/meta/{kind}/{urllib.parse.quote(item_id)}.json"
            try:
                body = _http_json(url, timeout=12)
                if isinstance(body, dict) and isinstance(body.get("meta"), dict):
                    meta = body["meta"]
                    break
            except (OSError, ValueError):
                continue
        if not meta:
            raise Fehler("Einzelheiten konnten nicht geladen werden.")
        norm = _normalize_meta(meta, kind) or {"id": item_id, "kind": kind, "title": item_id, "year": None, "poster": None, "backdrop": None, "genres": [], "runtime": None, "rating": None, "overview": None}
        known_lib = _read(self.cache, {}).get("library", [])
        norm["inLibrary"] = any(x["id"] == item_id and x.get("inLibrary") for x in known_lib)
        if kind == "series":
            by_season: dict[int, list[dict]] = {}
            for v in meta.get("videos") or []:
                if not isinstance(v, dict) or not v.get("id"):
                    continue
                season = int(v.get("season") or 0)
                episode = int(v.get("episode") or v.get("number") or 0)
                if season == 0 and episode == 0:
                    continue
                released = str(v.get("released") or "")[:10] or None
                by_season.setdefault(season, []).append({
                    "season": season,
                    "episode": episode,
                    "videoId": str(v["id"]),
                    "title": v.get("name") or v.get("title") or None,
                    "airDate": released,
                    "overview": v.get("overview") or v.get("description") or None,
                    "still": v.get("thumbnail") or None,
                })
            seasons = []
            for s in sorted(by_season, key=lambda n: (n == 0, n)):
                eps = sorted(by_season[s], key=lambda e: e["episode"])
                seasons.append({"season": s, "episodes": eps})
            norm["seasons"] = seasons
        return norm

    def streams(self, kind: str, video_id: str) -> list[dict]:
        """Fragt alle Stream-Addons ab und gibt nur direkte HTTP/HTTPS-Streams (z. B. Real-Debrid) zurück."""
        if kind not in KINDS:
            raise Fehler("Unbekannter Typ.")
        addons = [a for a in self._addons() if _supports(a.get("manifest") or {}, "stream", kind, video_id)]
        if not addons:
            raise Fehler("Kein Stremio-Stream-Addon gefunden.")

        def fetch(addon: dict) -> list[dict]:
            addon_name = (addon.get("manifest") or {}).get("name") or ""
            url = f"{addon['url']}/stream/{kind}/{urllib.parse.quote(video_id)}.json"
            try:
                body = _http_json(url, timeout=TIMEOUT_S)
                found = []
                for raw in (body.get("streams") or []):
                    if isinstance(raw, dict):
                        info = _stream_info(raw, addon_name)
                        if info:
                            found.append(info)
                return found
            except (OSError, ValueError) as e:
                print("stremio stream", url, e, file=sys.stderr, flush=True)
                return []

        found: list[dict] = []
        seen_urls: set[str] = set()
        with ThreadPoolExecutor(max_workers=min(6, len(addons))) as pool:
            for batch in pool.map(fetch, addons):
                for item in batch:
                    if item["url"] not in seen_urls:
                        seen_urls.add(item["url"])
                        found.append(item)
        found.sort(key=lambda s: -s["score"])
        return found

    def _subtitles(self, kind: str, video_id: str) -> list[dict]:
        addons = [a for a in self._addons() if _supports(a.get("manifest") or {}, "subtitles", kind, video_id)]
        if not addons:
            return []

        def fetch(addon: dict) -> list[dict]:
            url = f"{addon['url']}/subtitles/{kind}/{urllib.parse.quote(video_id)}.json"
            try:
                body = _http_json(url, timeout=SUB_TIMEOUT_S)
                return body.get("subtitles") or []
            except (OSError, ValueError):
                return []

        out: list[dict] = []
        seen: set[str] = set()
        with ThreadPoolExecutor(max_workers=min(4, len(addons))) as pool:
            for batch in pool.map(fetch, addons):
                for s in batch:
                    url = s.get("url") if isinstance(s, dict) else None
                    lang = str(s.get("lang") or "").lower()
                    if not isinstance(url, str) or not url.startswith("http") or url in seen:
                        continue
                    if lang and lang not in SUB_LANGS:
                        continue
                    seen.add(url)
                    out.append({"language": lang or "und", "url": url, "forced": "forced" in url.lower()})
        out.sort(key=lambda x: (0 if x["language"] in ("de", "deu", "ger") else 1, x["forced"]))
        return out[:12]

    def set_library(self, kind: str, item_id: str, title: str, poster: str | None, add: bool) -> bool:
        cfg = self._cfg()
        auth_key = cfg.get("authKey")
        if not auth_key:
            raise Fehler("Stremio ist nicht angemeldet.")
        now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        item = {
            "_id": item_id,
            "name": title,
            "type": kind,
            "poster": poster or "",
            "posterShape": "poster",
            "removed": not add,
            "temp": False,
            "_ctime": now,
            "_mtime": now,
            "state": {
                "lastWatched": now,
                "timeWatched": 0,
                "timeOffset": 0,
                "overallTimeWatched": 0,
                "timesWatched": 0,
                "flaggedWatched": 0,
                "duration": 0,
                "video_id": "",
                "watched": "",
                "noNotif": False,
            },
        }
        _api("datastorePut", {"type": "DatastorePut", "authKey": auth_key, "collection": "libraryItem", "changes": [item]})
        return add

    def launch(self, kind: str, item_id: str, video_id: str, url: str, name: str, again: bool, headers: dict | None = None, poster: str | None = None, backdrop: str | None = None) -> dict:
        if not isinstance(url, str) or not (url.startswith("http://") or url.startswith("https://")):
            raise Fehler("Ungültige Stream-Adresse.")
        result = self._result_path(video_id)
        os.makedirs(self.results, exist_ok=True)
        old = _read(result, {})
        known = _read(self.cache, {})
        resume = next((s for s in self.stands(known.get("cloud")) if s["videoId"] == video_id and not s["seen"]), None)
        # Metadaten im Ergebnis-Platzhalter merken, damit film.py beim Speichern id/videoId erhält oder stands() sie kennt.
        if not old:
            _write(result, {"id": item_id, "videoId": video_id, "position": 0, "duration": 0})
        job = {
            "url": url,
            "title": name,
            "result": result,
            "meta": {"id": item_id, "videoId": video_id},
            "start": 0 if again or not resume else max(0, resume["position"] - 3),
            "subtitle": old.get("subtitle"),
            "subtitles": self._subtitles(kind, video_id),
            "headers": headers or {},
        }
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "film.py")
        return {
            "job": {"argv": ["/usr/bin/python3", script, json.dumps(job)], "env": {}, "cwd": self.home, "key": f"stremio:{item_id}", "played": self.played},
            "art": {"cover": poster, "hero": backdrop or poster},
        }
