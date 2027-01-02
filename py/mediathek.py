"""Mediatheken (ARD, ZDF, ARTE, 3sat, ORF, SRF …) über MediathekViewWeb; gespielt wird mit film.py."""
import hashlib
import html
import http.client
import json
import os
import re
import ssl
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from ablage import read as _read, write as _write
from gemeinsam import Gemeinsam
from konsolen import Fehler

API = "https://mediathekviewweb.de/api/query"
TIMEOUT_S = 15
CACHE_MAX_AGE_S = 30 * 60
# Wie in filme.py: ab 93 % gilt eine Sendung als gesehen, unter 60 Sek. noch nicht angefangen.
SEEN = 0.93
LOOKED_S = 60
BROWSE_MIN_S = 900
# Folgen für Kinder sind kürzer.
KIDS_MIN_S = 300
PAGE, PAGES, FRESH = 1000, 5, 300
# So oft wird weit zurück gelesen; dazwischen kommt nur das Neueste dazu.
DEEP_MAX_AGE_S = 24 * 3600
EPISODES = 300
KNOWN_MAX = 3000
SEARCH_MIN_S = 120

CHANNELS = {
    "ARD": ("ARD", "#003480"),
    "ZDF": ("ZDF", "#d96b0c"),
    "ARTE.DE": ("ARTE", "#d93b18"),
    "3Sat": ("3sat", "#b0122b"),
    "PHOENIX": ("Phoenix", "#007380"),
    "KiKA": ("KiKA", "#558b2f"),
    "BR": ("BR", "#0064a8"),
    "NDR": ("NDR", "#143866"),
    "WDR": ("WDR", "#003d7a"),
    "SWR": ("SWR", "#005a87"),
    "MDR": ("MDR", "#006994"),
    "HR": ("hr", "#004b87"),
    "rbb": ("rbb", "#a31932"),
    "SR": ("SR", "#005596"),
    "ORF": ("ORF", "#b71c1c"),
    "SRF": ("SRF", "#c62828"),
}

PICTURE = re.compile(r"""<meta[^>]+(?:property|name)=["'](?:og|twitter):image["'][^>]*?content=["']([^"']+)|<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']""")
# Breite einer Kachel; nur die ARD liefert Bilder nach Maß.
TILE_WIDTH = 640
NOISE = re.compile(r"\b(?:Audiodeskription|Gebärdensprache|Hörfassung)\b|\((?:Originalversion|OV)\)", re.I)
SUB_TAG = re.compile(r"\s*\((?:mit Untertitel|UT|Untertitel)\)\s*$", re.I)
SSL_BUNDLES = ("/etc/ssl/cert.pem", "/etc/pki/tls/cert.pem", "/etc/ssl/certs/ca-certificates.crt")


def _ssl_context():
    cafile = next((b for b in SSL_BUNDLES if os.path.exists(b)), None)
    return ssl.create_default_context(cafile=cafile)


def _item_id(raw: dict) -> str:
    key = raw.get("id") or f"{raw.get('channel')}:{raw.get('topic')}:{raw.get('title')}:{raw.get('timestamp')}"
    return hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]


def _normalize(raw: dict) -> dict | None:
    url = (raw.get("url_video_hd") or raw.get("url_video") or "").strip()
    title = (raw.get("title") or "").strip()
    if not url or not title:
        return None
    channel_raw = (raw.get("channel") or "").strip()
    label, color = CHANNELS.get(channel_raw, (channel_raw or "Mediathek", "#2b5c8f"))
    clean_title = SUB_TAG.sub("", title).strip() or title
    sub = (raw.get("url_subtitle") or "").strip()
    # mpv liest direkte Untertiteldateien (VTT/SRT/TTML/XML), keine bloßen Verzeichnis-URLs.
    if sub and not re.search(r"\.(vtt|srt|ttml|xml|dfxp)(\?|$)", sub, re.I):
        sub = ""
    return {
        "id": _item_id(raw),
        "channel": channel_raw,
        "sender": label,
        "color": color,
        "topic": (raw.get("topic") or "").strip(),
        "title": clean_title,
        "description": (raw.get("description") or "").strip()[:600],
        "timestamp": int(raw.get("timestamp") or 0),
        "duration": int(raw.get("duration") or 0),
        "url": url,
        "hd": bool((raw.get("url_video_hd") or "").strip()),
        "subtitle": sub or None,
        "website": (raw.get("url_website") or "").strip(),
    }


def _dedup(items: list[dict], limit: int | None = None) -> list[dict]:
    """Entfernt Dubletten, fremdsprachiges ARTE sowie Hör- und Gebärdenfassungen."""
    best: dict[tuple[str, str, str], dict] = {}
    order: list[tuple[str, str, str]] = []
    for raw in items:
        if (raw.get("channel") or "").startswith("ARTE.") and raw["channel"] != "ARTE.DE":
            continue
        if NOISE.search(f"{raw.get('topic') or ''} {raw.get('title') or ''}"):
            continue
        item = _normalize(raw)
        if not item:
            continue
        key = (item["sender"].lower(), item["topic"].lower(), item["title"].lower())
        prev = best.get(key)
        if not prev:
            best[key] = item
            order.append(key)
        else:
            # HD und vorhandene Untertitel bevorzugen.
            score_new = (2 if item["hd"] else 0) + (1 if item["subtitle"] else 0)
            score_old = (2 if prev["hd"] else 0) + (1 if prev["subtitle"] else 0)
            if score_new > score_old:
                best[key] = item
    return [best[k] for k in order[:limit]]


def _show_key(item: dict) -> tuple[str, str]:
    return item["channel"], item["topic"] or item["title"]


def _shows(items: list[dict], old: list[dict]) -> list[dict]:
    """Je Reihe die neueste Folge; `single`, solange es nur eine gibt."""
    shows: dict[tuple[str, str], dict] = {}
    for item, single in [*((x, True) for x in items), *((x["item"], x["single"]) for x in old)]:
        now = shows.setdefault(_show_key(item), {"item": item, "single": single})
        if now["item"]["id"] != item["id"] or not single:
            now["single"] = False
    return sorted(shows.values(), key=lambda x: -x["item"]["timestamp"])


class Mediathek:
    def __init__(self, home: str, runtime: str, settings: str):
        self.home = home
        self.shared = Gemeinsam(settings)
        self.cache_path = os.path.join(runtime, "mediathek-cache.json")
        self.known_path = os.path.join(runtime, "mediathek-bekannt.json")
        self.played_path = os.path.join(runtime, "mediathek-gesehen.json")
        self.results = os.path.join(runtime, "mediathek")
        self.favorites_path = os.path.join(settings, "mediathek-favoriten.json")
        self.pictures_path = os.path.join(runtime, "mediathek-bilder.json")
        self.pictures: dict[str, str] = _read(self.pictures_path, {})
        self.writing = threading.Lock()
        # Startet, was aus den Rubriken kommt: Deren Adressen gelten nur kurz und stehen darum nicht in `known` (rubriken.py trägt sich hier ein).
        self.launch_title = None
        # Höchstens so viele Seiten der Sender gleichzeitig.
        self.asking = threading.Semaphore(4)

    def picture(self, item_id: str, tile: bool) -> str | None:
        """Adresse des Vorschaubilds. MediathekViewWeb kennt keine, darum steht sie auf der Seite des Senders."""
        if item_id not in self.pictures:
            page = _read(self.known_path, {}).get(item_id, {}).get("website", "")
            found = ""
            if page.startswith("https://"):
                try:
                    with self.asking, urllib.request.urlopen(urllib.request.Request(page, headers={"User-Agent": "Mozilla/5.0"}), timeout=TIMEOUT_S, context=_ssl_context()) as r:
                        hit = PICTURE.search(r.read(1_000_000).decode("utf-8", "replace"))
                    found = html.unescape(hit[1] or hit[2]) if hit else ""
                except urllib.error.HTTPError:
                    pass
                except (OSError, ValueError, http.client.HTTPException):
                    # Vielleicht nur gerade kein Netz: beim nächsten Mal wieder fragen.
                    return None
            with self.writing:
                self.pictures[item_id] = found if found.startswith("https://") else ""
                while len(self.pictures) > 1500:
                    del self.pictures[next(iter(self.pictures))]
                _write(self.pictures_path, self.pictures)
        url = self.pictures.get(item_id)
        return (re.sub(r"imwidth=\d+", f"imwidth={TILE_WIDTH}", url) if tile else url) if url else None

    def mark(self, item_id: str, seen: bool) -> list[dict]:
        """Als gesehen merken oder vergessen, wie weit es war."""
        path = self._result(item_id)
        if seen:
            length = _read(self.known_path, {}).get(item_id, {}).get("duration") or LOOKED_S
            os.makedirs(self.results, exist_ok=True)
            _write(path, {"position": max(length, LOOKED_S), "duration": max(length, LOOKED_S)})
        elif os.path.exists(path):
            os.remove(path)
        return self.stands()

    def _query(self, queries: list[dict], size: int = 120, duration_min: int = 0, offset: int = 0) -> list[dict]:
        body = {
            "queries": queries,
            "sortBy": "timestamp",
            "sortOrder": "desc",
            "future": False,
            "offset": offset,
            "size": size,
        }
        if duration_min:
            body["duration_min"] = duration_min
        req = urllib.request.Request(
            API,
            data=json.dumps(body).encode("utf-8"),
            headers={"Content-Type": "text/plain", "User-Agent": "Heimspiel/0.1"},
        )
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT_S, context=_ssl_context()) as r:
                data = json.load(r)
        except (OSError, ValueError, http.client.HTTPException) as e:
            print(f"mediathek query: {e}", file=sys.stderr, flush=True)
            raise Fehler("MediathekViewWeb antwortet gerade nicht.") from e
        if data.get("err"):
            raise Fehler(f"Mediathek-Fehler: {data['err']}")
        return (data.get("result") or {}).get("results") or []

    def latest(self, channel: str, topics: set[str]) -> list[dict]:
        """Das Neueste eines Senders aus diesen Reihen."""
        found = self._query([{"fields": ["channel"], "query": channel}], PAGE, BROWSE_MIN_S)
        items = _dedup([x for x in found if x.get("topic") in topics], 40)
        # Ihre Bilder und Adressen werden darüber gefunden.
        self._remember(items)
        return items

    def _remember(self, items: list[dict]):
        with self.writing:
            known = _read(self.known_path, {})
            for item in items:
                known.pop(item["id"], None)
                known[item["id"]] = item
            # Was am längsten nicht zu sehen war, fällt heraus; Angefangenes bleibt.
            if len(known) > KNOWN_MAX:
                active = {s["id"] for s in self.stands()}
                spare = [k for k in known if k not in active]
                for key in spare[: len(known) - KNOWN_MAX]:
                    del known[key]
            _write(self.known_path, known)

    def _result(self, item_id: str) -> str:
        safe = re.sub(r"[^a-f0-9]", "", item_id.lower())[:16]
        return os.path.join(self.results, f"{safe}.json")

    def stands(self) -> list[dict]:
        """Wo jede angefangene oder gesehene Mediathek-Sendung steht."""
        out = []
        for entry in os.scandir(self.results) if os.path.isdir(self.results) else []:
            stem, ext = os.path.splitext(entry.name)
            stand = _read(entry.path, {}) if ext == ".json" else {}
            if not stand.get("duration") or stand.get("position", 0) < LOOKED_S:
                continue
            out.append({
                "id": stem,
                "last": int(entry.stat().st_mtime),
                "position": stand["position"],
                "duration": stand["duration"],
                "seen": stand["position"] >= stand["duration"] * SEEN,
            })
        return sorted(out, key=lambda s: -s["last"])

    def browse(self, cached: bool = False, channel: str = "") -> dict:
        """Die Reihen eines Senders, die mit der neuesten Folge zuerst, dazu Favoriten und Angefangenes."""
        cache = _read(self.cache_path, {})
        bucket = cache.get(channel) or {}
        name, old = f"sender {channel}", bucket
        error: str | None = None

        def fetch() -> dict:
            now, shows = time.time(), bucket.get("shows", [])
            deep = not shows or now - bucket.get("deep", 0) > DEEP_MAX_AGE_S
            queries = [{"fields": ["channel"], "query": channel}] if channel else []
            shortest = KIDS_MIN_S if channel == "KiKA" else BROWSE_MIN_S
            if deep:
                with ThreadPoolExecutor(PAGES) as pool:
                    raw = [x for page in pool.map(lambda n: self._query(queries, PAGE, shortest, n * PAGE), range(PAGES)) for x in page]
            else:
                raw = self._query(queries, FRESH, shortest)
            return {"at": int(now), "deep": int(now) if deep else bucket["deep"], "shows": _shows(_dedup(raw), [] if deep else shows)}

        bucket = self.shared.newer(name, bucket)
        if not cached:
            try:
                bucket = self.shared.renew(name, CACHE_MAX_AGE_S, bucket if bucket.get("shows") else {}, fetch)
            except Fehler as e:
                error = str(e)
        if bucket is not old:
            cache[channel] = bucket
            _write(self.cache_path, cache)
        shows = bucket.get("shows", [])

        # „ZDF“ meint auch ZDF-tivi, so sucht auch MediathekViewWeb.
        favorites = _read(self.favorites_path, [])
        there = {_show_key(x["item"]) for x in shows}
        # Lieblingsreihen bleiben, auch wenn länger nichts Neues kam.
        shows = shows + [x for x in favorites if _show_key(x["item"]) not in there and channel in x["item"]["channel"]]
        liked = {_show_key(x["item"]) for x in favorites}
        self._remember([x["item"] for x in shows])
        known = _read(self.known_path, {})
        stands = self.stands()
        watching = [known[s["id"]] for s in stands if not s["seen"] and s["id"] in known and channel in known[s["id"]]["channel"]]
        answer = {"shows": [{**x, "favorite": _show_key(x["item"]) in liked} for x in shows], "watching": watching, "stands": stands}
        if error:
            answer["error"] = error
        return answer

    def show(self, channel: str, topic: str) -> dict:
        """Die Folgen einer Reihe, die neueste zuerst."""
        raw = self._query([{"fields": ["channel"], "query": channel}, {"fields": ["topic"], "query": topic}], PAGE, KIDS_MIN_S)
        # Die Suche findet auch Reihen, die nur ähnlich heißen.
        items = _dedup([x for x in raw if (x.get("topic") or "").strip() == topic and x.get("channel") == channel], EPISODES)
        self._remember(items)
        return {"items": items, "stands": self.stands()}

    def favorite(self, item_id: str, on: bool):
        """Merkt die Reihe, zu der eine Sendung gehört."""
        item = _read(self.known_path, {}).get(item_id)
        if not item:
            raise Fehler("Diese Reihe gibt es nicht mehr.")
        rest = [x for x in _read(self.favorites_path, []) if _show_key(x["item"]) != _show_key(item)]
        _write(self.favorites_path, [*rest, {"item": item, "single": False}] if on else rest)

    def search(self, text: str) -> dict:
        """Sucht über alle deutschsprachigen ÖR-Mediatheken."""
        term = (text or "").strip()
        if len(term) < 2:
            return {"items": []}
        raw = self._query([{"fields": ["topic", "title"], "query": term}], size=80, duration_min=SEARCH_MIN_S)
        items = _dedup(raw, limit=40)
        if items:
            self._remember(items)
        return {"items": items}

    def details(self, item_id: str) -> dict:
        """Einzelheiten einer Sendung plus weitere Folgen desselben Themas."""
        known = _read(self.known_path, {})
        item = known.get(item_id)
        if not item:
            raise Fehler("Diese Sendung ist nicht mehr im Verlauf.")
        related: list[dict] = []
        if item.get("topic"):
            try:
                queries = [{"fields": ["topic"], "query": item["topic"]}]
                if item.get("channel"):
                    queries.append({"fields": ["channel"], "query": item["channel"]})
                raw = self._query(queries, size=30, duration_min=SEARCH_MIN_S)
                related = [x for x in _dedup(raw, limit=16) if x["id"] != item["id"]]
                if related:
                    self._remember(related)
            except Fehler:
                related = []
        stand = next((s for s in self.stands() if s["id"] == item_id), None)
        return {"item": item, "related": related, "stand": stand}

    def launch(self, item_id: str, again: bool = False) -> dict:
        """Startbefehl für film.py (mit Vorspulen, Untertiteln und Weiterschauen)."""
        known = _read(self.known_path, {})
        item = known.get(item_id)
        if not item:
            raise Fehler("Diese Sendung gibt es nicht mehr.")
        if item.get("rubrik") and self.launch_title:
            return self.launch_title(item["rubrik"], again)
        os.makedirs(self.results, exist_ok=True)
        result = self._result(item_id)
        old = _read(result, {})
        stand = next((s for s in self.stands() if s["id"] == item_id and not s["seen"]), None)
        subtitles = [{"language": "de", "url": item["subtitle"], "forced": False}] if item.get("subtitle") else []
        title = f"{item['topic']}  ·  {item['title']}" if item.get("topic") and item["topic"].lower() not in item["title"].lower() else item["title"]
        job = {
            "url": item["url"],
            "title": title,
            "result": result,
            "start": 0 if again or not stand else max(0, stand["position"] - 3),
            "subtitle": old.get("subtitle"),
            "subtitles": subtitles,
        }
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "film.py")
        return {
            "job": {"argv": ["/usr/bin/python3", script, json.dumps(job)], "env": {}, "cwd": self.home, "key": f"mediathek:{item_id}", "played": self.played_path},
            "art": {"cover": self.picture(item_id, True), "hero": self.picture(item_id, False)},
        }
