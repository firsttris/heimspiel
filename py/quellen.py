"""Freie Mediatheken neben ARD und ZDF: ARTE, Pluto TV, Red Bull TV, ServusTV und SRF.

Alle gehen ohne Anmeldung. Pluto TV zeigt Werbung, sie steckt schon im Stream.
"""
import os
import re
import threading
import time
import urllib.parse
import uuid
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

from ablage import read as _read, write as _write
from gemeinsam import Gemeinsam
from konsolen import Fehler
from titel import ID, _age, _get, _iso, _plain, _title, _try


def _row(title: str, titles) -> dict:
    return {"title": title, "titles": [t for t in titles if t]}


# ---------- ARTE ----------

ARTE = "https://api-cdn.arte.tv/api/emac/v4/de/web/"
ARTE_PLAYER = "https://api.arte.tv/api/player/v2/config/de/"
# Je Bereich die Seiten von ARTE.
ARTE_PAGES = {"filme": ("CIN",), "serien": ("SER",), "dokus": ("DOR", "SCI", "HIS"), "kinder": ("FAM",)}
# Wie eine Reihe von ARTE hier heißt; None lässt sie weg, alles andere behält seinen Namen.
ARTE_NAMES = {
    "filme": {"Aktuelle Highlights": "Neu dabei", "Meistgesehen": "Gerade beliebt", "Neueste Videos": "Neu dabei", "Letzte Chance": "Nicht mehr lange da", "Spielfilme": "Spielfilme auf ARTE", "Hochspannung": "Krimis und Thriller", "Blow up": None, "Rund um den Film": None},
    "serien": {"Aktuelle Highlights": "Top-Serien", "Alle Serien": "Serien auf ARTE", "Krimi und Thriller": "Krimiserien", "Comedy": "Zum Lachen", "Drama": "Dramen", "Meistgesehen": "Top-Serien", "Neueste Videos": None, "Letzte Chance": None},
    "dokus": {
        "Aktuelle Highlights": "Gerade beliebt", "Meistgesehene Videos": "Gerade beliebt", "Neuste Videos": "Neu dabei", "Letzte Chance": "Nicht mehr lange da", "Unsere Doku-Highlights": "Spannende Dokus und Reportagen",
        "Unsere besten Reportagen": "Spannende Dokus und Reportagen", "Unsere großen Dokureihen": "Dokuserien", "Porträts": "Menschen", "Tierdokus": "Tiere und Natur", "Wissenschaft": "Wissen", "Technik und Innovation": "Wissen",
        "Die Welt entdecken": "Reisen", "Top Teaser": None, "Highlights": None,
    },
    "kinder": {"Top Teaser": None, "Alle Videos": "Für die ganze Familie", "Im Reich der Tiere": "Tiere und Natur", "Filme und Serien": "Filme und Märchen"},
}
# Zehn Titel je Antwort; von diesen Reihen lohnen sich mehr.
ARTE_LONG = {"Spielfilme auf ARTE": 5, "Serien auf ARTE": 5}


class Arte:
    name = "ARTE"

    @staticmethod
    def _picture(raw: dict, size: str, text: bool = False) -> str:
        url = str((raw.get("mainImage") or {}).get("url") or "")
        if not url.startswith("https://"):
            return ""
        return url.split("?")[0].replace("__SIZE__", size) + ("?type=TEXT" if text else "")

    def _from(self, raw: dict, show: str = "") -> dict | None:
        kind, item, there = raw.get("kind") or {}, raw.get("programId") or "", raw.get("availability") or {}
        name, more = _plain(raw.get("title")), _plain(raw.get("subtitle"))
        if not ID.fullmatch(item) or not name:
            return None
        common = {
            "text": _plain(raw.get("shortDescription") or raw.get("teaserText")), "sender": "ARTE", "fsk": _age(raw.get("ageRating")),
            "poster": self._picture(raw, "500x750", True), "tile": self._picture(raw, "720x406"), "picture": self._picture(raw, "1920x1080"),
        }
        if kind.get("code") in ("TV_SERIES", "MAGAZINE"):
            return _title(f"arte-serie:{item}", kind="series", title=name, line=more, **common)
        begin = _iso(there.get("start"))
        if kind.get("code") != "SHOW" or not raw.get("duration") or there.get("hasVideoStreams") is False or begin > time.time():
            return None
        number = raw.get("episodeInfo") or {}
        name, _, extra = name.partition(" | ")
        more = more.partition(" | ")[0]
        return _title(
            f"arte:{item}", title=name, line=more or extra, show=show, duration=int(raw["duration"]), until=_iso(there.get("end")), date=begin,
            season=int(number.get("season") or 0), episode=int(number.get("episode") or 0), **common,
        )

    @staticmethod
    def _issues(titles: list[dict]) -> list[dict]:
        """Bei Magazinen heißt jede Ausgabe gleich, und erst der Zusatz sagt, worum es geht."""
        count = Counter(name for name, _ in {(t["title"], t["line"]) for t in titles if t["kind"] == "film"})
        return [{**t, "title": t["line"], "line": "", "showTitle": t["title"]} if t["kind"] == "film" and t["line"] and count[t["title"]] > 1 else t for t in titles]

    def rows(self, area: str) -> list[dict]:
        names, zones = ARTE_NAMES[area], []
        with ThreadPoolExecutor(6) as pool:
            for page in pool.map(lambda p: _try(f"{ARTE}pages/{p}"), ARTE_PAGES[area]):
                zones += [z for z in page.get("zones") or [] if (z.get("content") or {}).get("data")]

            def read(zone):
                title, content = _plain(zone.get("title")), zone["content"]
                title = names.get(title, title)
                found, paging = list(content["data"]), content.get("pagination") or {}
                address = str((paging.get("links") or {}).get("next") or "")
                if title and address.startswith(ARTE):
                    for n in range(2, 1 + min(int(paging.get("pages") or 1), ARTE_LONG.get(title, 2))):
                        found += _try(re.sub(r"page=\d+", f"page={n}", address)).get("data") or []
                return _row(title or "", self._issues([t for t in map(self._from, found) if t]))

            return [r for r in pool.map(read, zones) if r["title"]]

    def series(self, ref: str, item: str) -> dict:
        page = _get(f"{ARTE}collections/{urllib.parse.quote(item)}")
        zones = [((z.get("code") or ""), (z.get("content") or {}).get("data") or [], z) for z in page.get("zones") or []]
        about = next((t for code, data, _ in zones if code.startswith("collection_content") for t in (self._from({**x, "programId": item}) for x in data) if t), None)
        episodes, staffel = [], 0
        for code, data, zone in zones:
            if not code.startswith(("collection_subcollection", "collection_videos")) or not data:
                continue
            staffel += code.startswith("collection_subcollection")
            address = str((((zone.get("content") or {}).get("pagination") or {}).get("links") or {}).get("next") or "")
            pages = int(((zone.get("content") or {}).get("pagination") or {}).get("pages") or 1)
            if address.startswith(ARTE) and pages > 1:
                with ThreadPoolExecutor(4) as pool:
                    for more in pool.map(lambda n: _try(re.sub(r"page=\d+", f"page={n}", address)).get("data") or [], range(2, 1 + min(pages, 10))):  # noqa: B023 - map läuft im selben Durchlauf leer
                        data = [*data, *more]
            for t in filter(None, (self._from(x, ref) for x in data)):
                # „Des, ein unscheinbarer Mörder (1/3)“: Der Name der Serie steht schon darüber.
                part = re.search(r"\((\d+)/(\d+)\)$", t["title"])
                name = t["line"] or (f"Teil {part[1]} von {part[2]}" if part and about and t["title"].startswith(about["title"]) else t["title"])
                episodes.append({**t, "season": t["season"] or (max(1, staffel) if t["episode"] else 0), "title": name})
        title = about or _title(ref, title="Serie", sender="ARTE")
        return {"title": {**title, "ref": ref, "id": _title(ref)["id"], "kind": "series", "duration": 0}, "episodes": episodes, "endless": False}

    @staticmethod
    def _config(item: str) -> dict:
        return ((_get(ARTE_PLAYER + urllib.parse.quote(item)).get("data") or {}).get("attributes")) or {}

    @staticmethod
    def _blocked(raw: dict) -> str:
        if raw.get("streams"):
            return ""
        begin = re.search(r"T(\d\d):", str(((raw.get("restriction") or {}).get("timeSlot") or {}).get("startDate") or ""))
        return f"ARTE zeigt das erst ab {int(begin[1])} Uhr." if begin else "ARTE gibt dieses Video gerade nicht frei."

    def blocked(self, item: str) -> str:
        return self._blocked(self._config(item))

    def stream(self, item: str) -> tuple[str, list[dict]]:
        raw = self._config(item)
        if blocked := self._blocked(raw):
            raise Fehler(blocked)
        # Die erste Fassung ist die für deutsche Zuschauer; Tonspuren und Untertitel stecken im Stream.
        url = next((s["url"] for s in raw["streams"] if str(s.get("url", "")).startswith("https://")), "")
        if not url:
            raise Fehler("Zu diesem Video gibt es gerade keinen Stream.")
        return url, []

    def search(self, term: str) -> list[dict]:
        found = _try(f"{ARTE}pages/SEARCH/?query={urllib.parse.quote(term)}")
        return self._issues([t for z in found.get("zones") or [] for t in map(self._from, (z.get("content") or {}).get("data") or []) if t])


# ---------- Pluto TV ----------

PLUTO_START = "https://boot.pluto.tv/v4/start?"
PLUTO = "https://service-vod.clusters.pluto.tv/v4/vod/"
PLUTO_SESSION_S = 3 * 3600
PLUTO_AGE_S = 6 * 3600
# Das Erscheinungsjahr steht nur in der Adresse: „rounders-de-1998-1-1“.
PLUTO_YEAR = re.compile(r"-((?:19|20)\d\d)-\d+-\d+")
# Je Bereich: wie die Reihe hier heißt und woraus sie bei Pluto TV kommt.
PLUTO_ROWS = {
    "filme": {
        "Gerade beliebt": ("Beliebte Filme",), "Neu dabei": ("Neue Filme",), "Komödien": ("Komödien", "Deutsche Komödien", "Kultkomödien"), "Krimis und Thriller": ("Thriller", "Crime"), "Dramen": ("Drama",),
        "Romantisch": ("Rom-Coms", "Romantische Filme", "Romantisches Drama"), "Klassiker und Kultfilme": ("Kultfilme", "Deutsche Kultfilme"), "Für die ganze Familie": ("Familienfilme", "Tierfilme"),
        "Action und Abenteuer": ("Action", "Abenteuer"), "Science-Fiction und Fantasy": ("Sci-Fi & Fantasy",), "Western": ("Western-Filme",), "Historische Filme": ("Historische Filme",), "Horror": ("Horror",), "Musikfilme": ("Musikfilme",),
    },
    "serien": {
        "Top-Serien": ("Beliebte Serien",), "Krimiserien": ("Krimi-Serien", "Crime"), "Internationale Serien": ("Britische Serien", "Serien aus Europa"), "Dramen": ("Drama", "Arztserien", "Soaps"), "Zum Lachen": ("Sitcoms", "Comedy"),
        "Kultserien": ("Kultserien", "Deutsche Kultserien", "Star Trek"), "Science-Fiction und Mystery": ("Sci-Fi & Fantasy", "Mystery"), "Action und Western": ("Action", "Western-Serien"), "Anime": ("Animania",),
    },
    "dokus": {
        "Gerade beliebt": ("Verborgene Schätze",), "Neu dabei": ("Neue Dokus & Magazine",), "Tiere und Natur": ("Tierdokus", "Naturfilme"), "Geschichte": ("Geschichte & Weltgeschehen", "Deutsche Geschichte"), "Wissen": ("Wissenschaft",),
        "Reisen": ("Reisen", "Abenteuerreisen", "Marco Polo TV"), "Menschen": ("Biografien",), "True Crime": ("True Crime",), "Kultur": ("Popkultur", "Snobkultur"),
    },
    "sport": {"Motorsport": ("Motorsport",), "Extremsport": ("Extremsport",), "Red Bull TV": ("Red Bull TV presents",), "Sportfilme": ("Sportfilme",), "Darts": ("Pluto liebt darts",)},
    "kinder": {"Kindersendungen": ("Kids",)},
    "shows": {"Reality": ("Reality",), "Unterhaltung": ("Entertainment", "Lifestyle")},
}


class Pluto:
    name = "Pluto TV"

    def __init__(self, runtime: str, shared: Gemeinsam):
        self.shared = shared
        self.path = os.path.join(runtime, "mediathek-pluto.json")
        self.lock, self.reading = threading.Lock(), threading.Lock()
        self.session: tuple[float, dict] = (0, {})
        self.held: dict = {}

    def _start(self) -> dict:
        with self.lock:
            if time.time() - self.session[0] > PLUTO_SESSION_S:
                found = _get(PLUTO_START + urllib.parse.urlencode({
                    "appName": "web", "appVersion": "9", "deviceVersion": "140", "deviceModel": "web", "deviceMake": "chrome", "deviceType": "web", "clientID": str(uuid.uuid4()),
                    "clientModelNumber": "1.0.0", "serverSideAds": "false", "drmCapabilities": "",
                }))
                if not found.get("sessionToken"):
                    raise Fehler("Pluto TV antwortet gerade nicht.")
                self.session = (time.time(), found)
            return self.session[1]

    def _ask(self, path: str) -> dict:
        return _get(PLUTO + path, {"Authorization": f"Bearer {self._start()['sessionToken']}"})

    @staticmethod
    def _pictures(raw: dict) -> dict:
        # Die Adresse nennt die Größe gleich mit.
        sized = lambda url, w, h: re.sub(r"([?&])w=\d+", rf"\g<1>w={w}", re.sub(r"([?&])h=\d+", rf"\g<1>h={h}", url)) if str(url).startswith("https://") else ""
        covers = {c.get("aspectRatio"): c.get("url") or "" for c in raw.get("covers") or []}
        # `poster16_9` ist oft nur das Logo von Pluto TV.
        wide = (raw.get("featuredImage") or {}).get("path") or covers.get("16:9") or (raw.get("poster16_9") or {}).get("path") or ""
        return {"poster": sized(covers.get("347:500", ""), 480, 692), "tile": sized(wide, 720, 405), "picture": sized(wide, 1600, 900)}

    def _from(self, raw: dict, show: dict | None = None) -> dict | None:
        item, name = raw.get("_id") or "", _plain(raw.get("name"))
        if not ID.fullmatch(item) or not name:
            return None
        common = {"title": name, "text": _plain(raw.get("summary") or raw.get("description")), "sender": "Pluto TV", "fsk": _age(raw.get("rating")), **self._pictures(raw)}
        if raw.get("type") == "series":
            return _title(f"pluto-serie:{item}", kind="series", line=_plain(raw.get("genre")), seasons=len(raw.get("seasonsNumbers") or []), **common)
        if not (raw.get("stitched") or {}).get("path"):
            return None
        # `duration` rechnet die Werbung mit.
        long = int((raw.get("originalContentDuration") or raw.get("duration") or 0) / 1000)
        if show:
            common["picture"] = common["picture"] or show["picture"]
            return _title(f"pluto:{item}", duration=long, season=_age(raw.get("season")), episode=_age(raw.get("number")), show=show["ref"], showTitle=show["title"], **common)
        made = PLUTO_YEAR.search(str(raw.get("slug") or ""))
        return _title(f"pluto:{item}", line=_plain(raw.get("genre")), duration=long, year=int(made[1]) if made else 0, **common)

    def catalog(self) -> dict:
        """Alles, was Pluto TV auf Abruf hat: die Titel und die Reihen daraus."""
        held = self.held or _read(self.path, {})
        if time.time() - held.get("at", 0) < PLUTO_AGE_S:
            self.held = held
            return held

        def fetch() -> dict:
            token = self._start()["sessionToken"]
            found = _try(f"{PLUTO}categories?includeItems=true&offset=1000&page=1&sort=number%3Aasc", {"Authorization": f"Bearer {token}"})
            titles, rows = {}, []
            for c in found.get("categories") or []:
                there = [t for t in map(self._from, c.get("items") or []) if t]
                titles.update({t["ref"]: t for t in there})
                rows.append([c.get("name") or "", [t["ref"] for t in there]])
            if not titles:
                raise Fehler("Pluto TV antwortet gerade nicht.")
            return {"at": int(time.time()), "titles": titles, "rows": rows}

        with self.reading:
            if time.time() - self.held.get("at", 0) < PLUTO_AGE_S:
                return self.held
            try:
                self.held = self.shared.renew("pluto", PLUTO_AGE_S, held, fetch)
            except Fehler:
                return held or {"titles": {}, "rows": []}
            _write(self.path, self.held)
            return self.held

    def rows(self, area: str) -> list[dict]:
        found = self.catalog()
        by_name: dict[str, list] = {}
        # „Drama“ gibt es zweimal: bei den Filmen und bei den Serien.
        for name, refs in found["rows"]:
            by_name.setdefault(name, []).extend(refs)
        return [_row(name, [found["titles"][ref] for source in sources for ref in by_name.get(source, [])]) for name, sources in PLUTO_ROWS[area].items()]

    def series(self, ref: str, item: str) -> dict:
        raw = self._ask(f"series/{urllib.parse.quote(item)}/seasons?offset=1000&page=1")
        about = self._from({**raw, "_id": item, "type": "series"}) or _title(ref, kind="series", title="Serie", sender="Pluto TV")
        about["seasons"] = len(raw.get("seasons") or [])
        return {"title": about, "episodes": [t for s in raw.get("seasons") or [] for t in (self._from(e, about) for e in s.get("episodes") or []) if t], "endless": False}

    def blocked(self, item: str) -> str:
        return ""

    def stream(self, item: str) -> tuple[str, list[dict]]:
        start = self._start()
        server = str((start.get("servers") or {}).get("stitcher") or "")
        if not server.startswith("https://"):
            raise Fehler("Pluto TV antwortet gerade nicht.")
        return f"{server}/v2/stitch/hls/episode/{urllib.parse.quote(item)}/master.m3u8?{start.get('stitcherParams', '')}&jwt={start['sessionToken']}&masterJWTPassthrough=true", []

    def search(self, term: str) -> list[dict]:
        words = term.lower().split()
        found = [t for t in self.catalog()["titles"].values() if all(w in t["title"].lower() for w in words)]
        return sorted(found, key=lambda t: not t["title"].lower().startswith(term.lower()))[:30]


# ---------- Red Bull TV ----------

REDBULL = "https://api.redbull.tv/v3/"
REDBULL_STREAM = "https://dms.redbull.tv/v5/destination/rbtv/{}/personal_computer/chrome/de/de_DE/playlist.m3u8"
REDBULL_SESSION_S = 24 * 3600
REDBULL_SEASONS = 15
REDBULL_NAMES = {"Empfohlen": "Red Bull TV", "Highlights": "Red Bull TV", "Need for Speed?": "Motorsport", "Winter Action": "Wintersport", "Wiederholungen": "Ganze Spiele und Wettkämpfe", "Filme und Dokumentationen": "Sport-Dokus", "Serien": "Sportserien"}
REDBULL_SOON = re.compile(r"demnächst|upcoming|athlet", re.I)


class RedBull:
    name, prefix, space = "Red Bull TV", "redbull", "rbtv"

    def __init__(self):
        self.lock = threading.Lock()
        self.session: tuple[float, str] = (0, "")

    def _ask(self, path: str, must: bool = True) -> dict:
        with self.lock:
            if time.time() - self.session[0] > REDBULL_SESSION_S:
                self.session = (time.time(), str(_get(f"{REDBULL}session?namespace={self.space}&category=personal_computer&os_family=http&locale=de_DE").get("token") or ""))
        return (_get if must else _try)(f"{REDBULL}{path}{'&' if '?' in path else '?'}namespace={self.space}", {"Authorization": self.session[1]}, **({} if must else {"quiet": True}))

    def _picture(self, item: str, there: list, shape: str, width: int) -> str:
        name = next((n for n in (f"rbtv_{kind}_{shape}" for kind in ("display_art", "cover_art", "background")) if n in there), None)
        return f"https://resources.redbull.tv/{item}/{name}/im:i:w_{width},q_80?namespace={self.space}" if name else ""

    def _from(self, raw: dict, show: dict | None = None) -> dict | None:
        item, kind = str(raw.get("id") or "").removeprefix("page:"), raw.get("content_type")
        name = _plain(raw.get("title"))
        if not ID.fullmatch(item) or not name:
            return None
        there = raw.get("resources") or []
        common = {
            "title": name, "text": _plain(raw.get("long_description") or raw.get("short_description")), "sender": self.name,
            "poster": self._picture(item, there, "portrait", 480), "tile": self._picture(item, there, "landscape", 720), "picture": self._picture(item, there, "landscape", 1600),
        }
        if kind == "show":
            return _title(f"{self.prefix}-serie:{item}", kind="series", **common)
        if kind not in ("film", "clip", "video", "episode", "live_program") or (kind == "live_program" and not raw.get("playable", True)):
            return None
        parent = show["ref"] if show else f"{self.prefix}-serie:{raw['parent_id']}" if str(raw.get("parent_id") or "").startswith("rrn:content:shows:") else ""
        return _title(
            f"{self.prefix}:{item}", date=_iso((raw.get("status") or {}).get("start_time")), year=_age(raw.get("year")), duration=int((raw.get("duration") or 0) / 1000), season=int(raw.get("season_number") or 0), episode=int(raw.get("episode_number") or 0),
            show=parent, showTitle=show["title"] if show else _plain(raw.get("show_name")), **common,
        )

    def rows(self, area: str) -> list[dict]:
        found = [c for c in self._ask("products/discover").get("collections") or [] if c.get("id") and not REDBULL_SOON.search(c.get("label") or "")]
        if area == "dokus":
            found = [c for c in found if c.get("label") == "Filme und Dokumentationen"]
        with ThreadPoolExecutor(5) as pool:
            items = pool.map(lambda c: self._ask(f"collections/{urllib.parse.quote(c['id'])}?limit=40", must=False).get("items") or [], found)
            rows = [_row(REDBULL_NAMES.get(_plain(c.get("label")), _plain(c.get("label"))), map(self._from, there)) for c, there in zip(found, items)]
        return [{**r, "title": "Sport"} for r in rows] if area == "dokus" else rows

    def series(self, ref: str, item: str) -> dict:
        raw = self._ask(f"products/{urllib.parse.quote(item)}")
        about = self._from({**raw, "id": item, "content_type": "show"}) or _title(ref, kind="series", title="Serie", sender=self.name)
        episodes = []
        # Wie viele Staffeln es gibt, steht nirgends; eine fehlende antwortet mit einem Fehler.
        for n in range(1, REDBULL_SEASONS + 1):
            season = self._ask(f"collections/{urllib.parse.quote(item)}:season:{n}?limit=100", must=False).get("items") or []
            if not season:
                break
            episodes += [t for t in (self._from(x, about) for x in season) if t]
        return {"title": about, "episodes": episodes, "endless": False}

    def blocked(self, item: str) -> str:
        return ""

    def stream(self, item: str) -> tuple[str, list[dict]]:
        return REDBULL_STREAM.format(urllib.parse.quote(item, safe=":")), []

    def search(self, term: str) -> list[dict]:
        found = self._ask(f"search?q={urllib.parse.quote(term)}", must=False)
        return [t for c in found.get("collections") or [] for t in map(self._from, c.get("items") or []) if t]


# ---------- ServusTV ----------

SERVUS_STREAM = "https://play.redbull.com/main/v1/stv/de/de/personal_computer/http/{}.m3u8"
# Je Bereich: die Seiten von ServusTV und wie ihre Reihen hier heißen; was fehlt, bleibt weg, vor allem Talk und Nachrichten.
SERVUS_ROWS = {
    "filme": (("AA-1U4EBFXK52111",), {"Spielfilme": "Krimis und Thriller", "ServusTV Krimi-Highlights": "Krimis und Thriller"}),
    "dokus": (("PN-discover", "sendungen"), {"Natur": "Tiere und Natur", "Doku-Serien": "Dokuserien", "Natur & Abenteuer": "Dokuserien", "Reportagen & Dokus": "Spannende Dokus und Reportagen", "Wissen": "Wissen"}),
    "sport": (("PN7TCNATC1Q2LSY",), {"Sport-Highlights": "Extremsport", "MotoGP: Neueste Videos": "Motorsport", "Wintersport: Neueste Videos": "Wintersport", "Sport: Die besten Dokus": "Sport-Dokus"}),
}
# Kürzeres sind Schnipsel aus Gesprächen.
SERVUS_MIN_S = 8 * 60


class Servus(RedBull):
    """ServusTV gehört zu Red Bull und hat dieselbe Schnittstelle."""
    name, prefix, space = "ServusTV", "servus", "stv"

    def _from(self, raw: dict, show: dict | None = None) -> dict | None:
        title = super()._from(raw, show)
        if not title or title["kind"] == "series":
            return title
        if raw.get("content_type") == "live_program" or title["duration"] < SERVUS_MIN_S:
            return None
        parent, chapter = str(raw.get("parent_id") or ""), re.match(r"(?:Episode|Folge|EP)\s*(\d+)", str(raw.get("chapter") or raw.get("title") or ""))
        if not show and raw.get("content_type") == "episode" and ID.fullmatch(parent):
            title["show"], title["showTitle"] = f"servus-serie:{parent}", _plain(raw.get("subheading"))[:60]
        return {**title, "season": title["season"] or _age(raw.get("season")), "episode": title["episode"] or (int(chapter[1]) if chapter else 0)}

    def rows(self, area: str) -> list[dict]:
        pages, names = SERVUS_ROWS[area]
        found = [c for p in pages for c in self._ask(f"products/{p}", must=False).get("collections") or [] if c.get("id") and _plain(c.get("label")) in names]
        with ThreadPoolExecutor(5) as pool:
            items = pool.map(lambda c: self._ask(f"collections/{urllib.parse.quote(c['id'])}?limit=40", must=False).get("items") or [], found)
            return [_row(names[_plain(c["label"])], map(self._from, there)) for c, there in zip(found, items)]

    def series(self, ref: str, item: str) -> dict:
        raw = self._ask(f"products/{urllib.parse.quote(item)}")
        about = self._from({**raw, "id": item, "content_type": "show"}) or _title(ref, kind="series", title="Sendung", sender=self.name)
        there = self._ask(f"collections/{urllib.parse.quote(item)}:all_episodes?limit=100", must=False).get("items") or []
        return {"title": about, "episodes": [t for t in (self._from(x, about) for x in there) if t], "endless": False}

    def stream(self, item: str) -> tuple[str, list[dict]]:
        return SERVUS_STREAM.format(urllib.parse.quote(item)), []


# ---------- SRF ----------

# Was davon Doku und Reportage ist; der Rest sind Nachrichten, Talk und Unterhaltung auf Schweizerdeutsch.
SRF_SHOWS = {"DOK", "NZZ Format", "Reporter", "Einstein", "Dokumentationen aus aller Welt", "rec.", "Impact Reportage", "Impact Investigativ", "Inside High Society St. Moritz", "True Crime Schweiz"}


class Srf:
    """Das SRF kommt über MediathekViewWeb; `form` macht daraus einen Titel dieser Ansicht."""
    name = "SRF"

    def __init__(self, mediathek, form):
        self.mediathek, self.form = mediathek, form

    def rows(self, area: str) -> list[dict]:
        return [_row("Dokus aus der Schweiz", map(self.form, self.mediathek.latest("SRF", SRF_SHOWS)))]

    def search(self, term: str) -> list[dict]:
        """Darin sucht schon das Verzeichnis."""
        return []
