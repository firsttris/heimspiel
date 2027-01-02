"""Live-TV aus öffentlichen M3U-Listen und XMLTV-EPG: Senderliste, Programm und Startbefehl für sender.py."""
import gzip
import hashlib
import http.client
import io
import os
import re
import socket
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from functools import partial
from statistics import median

from ablage import read as _read, write
from konsolen import Fehler
from noten import Noten
from radio import band_of
from sender_extra import PLAYLIST as EXTRA_RADIO

TIMEOUT_S = 20
LIST_MAX_AGE_S = 6 * 3600
# Antwortete eine Liste nicht, wird bald wieder gefragt. So lange bleiben ihre Sender von vorher stehen.
RETRY_S = 3600
KEEP_S = 7 * 86400
# Die Programmlisten reichen Tage voraus, sind aber groß.
EPG_MAX_AGE_S = 8 * 3600
EPG_PAST_S = 3600
EPG_FUTURE_S = 32 * 3600
# Was je Sendung gemerkt wird; ältere Ablagen werden neu geholt.
EPG_VERSION = 2
# So weit kennt der Player das Programm, ohne nachzuladen.
PLAYER_AHEAD_S = 6 * 3600
# Die Übersicht zeigt auch, was gerade zu Ende ging.
PLAYER_PAST_S = 3600
# Ein Sender, der an mehreren Abenden nicht kam, verschwindet für eine Weile aus der Liste.
DEAD_AFTER = 2
DEAD_S = 7 * 86400
# Regionalfenster, die in Senderliste und Programm ganz verschieden heißen.
ALIASES = {
    "swrfernsehenbadenwurttemberg.de": "SWRBW.de", "swrfernsehenrheinlandpfalz.de": "SWRRP.de", "radiobremenfernsehen.de": "RadioBremenTV.de",
    "servustvosterreich.at": "ServusTV.at", "nickelodeon.de": "Nick.de",
}

# Vorkonfigurierte, kostenlose und freie IPTV-Pakete.
PACKS = [
    {
        "id": "dach",
        "label": "DACH Free-TV",
        "badge": "Free-TV",
        "color": "#2b5c8f",
        "default": True,
        "sources": [
            {"url": "https://raw.githubusercontent.com/jnk22/kodinerds-iptv/master/iptv/kodi/kodi_tv_main.m3u"},
            {"url": "https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/playlist_germany.m3u8", "group": "Deutschland"},
            {"url": "https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/playlist_austria.m3u8", "group": "Österreich"},
            {"url": "https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/playlist_switzerland.m3u8", "group": "Schweiz"},
        ],
        "epg": [f"https://iptv-epg.org/files/epg-{c}.xml.gz" for c in ("de", "at", "ch")],
    },
    {
        "id": "pluto",
        "label": "Pluto TV (DE)",
        "badge": "Pluto",
        "color": "#7c3aed",
        "default": True,
        "sources": [
            {"url": "https://raw.githubusercontent.com/BuddyChewChew/app-m3u-generator/main/playlists/plutotv_all.m3u", "filter_group": "Germany", "group": "Pluto TV"},
        ],
        "epg": "https://github.com/matthuisman/i.mjh.nz/raw/master/PlutoTV/de.xml.gz",
    },
    {
        "id": "samsung",
        "label": "Samsung TV Plus (DE)",
        "badge": "Samsung",
        "color": "#1d4ed8",
        "default": True,
        "sources": [
            {"url": "https://raw.githubusercontent.com/BuddyChewChew/app-m3u-generator/main/playlists/samsungtvplus_all.m3u", "filter_group": "Germany", "group": "Samsung TV Plus"},
        ],
        "epg": "https://github.com/matthuisman/i.mjh.nz/raw/master/SamsungTVPlus/de.xml.gz",
    },
    {
        "id": "plex",
        "label": "Plex Live TV (EN)",
        "badge": "Plex",
        "color": "#ca8a04",
        "default": False,
        "sources": [
            {"url": "https://raw.githubusercontent.com/BuddyChewChew/app-m3u-generator/main/playlists/plex_all.m3u", "filter_group": "United Kingdom", "group": "Plex Live"},
        ],
        "epg": "https://github.com/matthuisman/i.mjh.nz/raw/master/Plex/gb.xml.gz",
    },
    {
        "id": "music",
        "label": "Musik-TV",
        "badge": "Musik",
        "color": "#db2777",
        "default": False,
        "sources": [
            {"url": "https://iptv-org.github.io/iptv/categories/music.m3u", "group": "Musik-TV"},
        ],
    },
    {
        "id": "news",
        "label": "Welt-News",
        "badge": "News",
        "color": "#dc2626",
        "default": False,
        "sources": [
            {"url": "https://iptv-org.github.io/iptv/categories/news.m3u", "group": "Welt-News"},
        ],
    },
    {
        "id": "radio",
        "label": "Radio (DE)",
        "badge": "Radio",
        "color": "#0d9488",
        "default": False,
        "sources": [
            {"url": "https://raw.githubusercontent.com/jnk22/kodinerds-iptv/master/iptv/kodi/kodi_radio.m3u", "group": "Radio"},
            {"text": EXTRA_RADIO, "group": "Radio"},
        ],
    },
]

# Aus den vielen Bezeichnungen der Programmlisten wird eine von wenigen Arten; die erste passende zählt.
GENRES = [(name, re.compile(words)) for name, words in (
    ("news", r"nachrichten|\bnews|politi|wetter"),
    ("sport", r"sport|fu(ß|ss)ball|football|soccer|boxen|wrestling|tennis"),
    ("kids", r"kinder|\bkids|children|zeichentrick|ages \d"),
    ("music", r"musi[ck]\b|konzert|concert"),
    ("doc", r"do[ck]u|wissen|natur|geschichte|history|reise|travel|report|tier|bildung|educational|\bscience\b(?! ?fiction)"),
    ("show", r"reality|show|unterhaltung|magazin|talk|koch|cooking|lifestyle|ratgeber|kultur|gesellschaft"),
    ("series", r"serie|series|sitcom|soap|krimi|crime|drama|com.die|comedy|action|fantasy|thriller|mystery|fiction|sci-fi|abenteuer|adventure|animation|anime|telenovela|western|romanti|horror"),
)]
FILM = re.compile(r"\bfilm|spielfilm|\bmovie")
STORY = re.compile(r"drama|com.die|comedy|action|krimi|thriller|romanti|western|horror|fiction|fantasy|abenteuer|animation|kinder|mystery")
NO_FILM = re.compile(r"serie|sitcom|soap|telenovela|do[ck]u|nachrichten|\bnews|sport|magazin|show|reality|musi|natur|politi|report|unterhaltung|ratgeber|erwachsene|eroti|wissen")
FILM_S = (65 * 60, 4 * 3600)
# So heißt es im Programm, wenn ein Sender den Betrieb eingestellt hat.
GONE = re.compile(r"sender nicht mehr verfügbar|sendebetrieb eingestellt|sender eingestellt", re.I)

ATTR = re.compile(r'([\w-]+)="([^"]*)"')
NORM = re.compile(r"\b(hd|sd|uhd|fhd|4k|de|at|ch)\b|[^a-z0-9]+")
XMLTV_TIME = re.compile(r"^(\d{14})(?:\s*([+-]\d{4}))?")
SSL_BUNDLES = ("/etc/ssl/cert.pem", "/etc/pki/tls/cert.pem", "/etc/ssl/certs/ca-certificates.crt")


def _ssl_context():
    cafile = next((b for b in SSL_BUNDLES if os.path.exists(b)), None)
    return ssl.create_default_context(cafile=cafile)


def _download(url: str, limit: int = 40_000_000) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=TIMEOUT_S, context=_ssl_context()) as r:
        data = r.read(limit)
        size = int(r.headers.get("Content-Length") or 0)
        if len(data) < min(size, limit):
            raise OSError("Die Verbindung brach ab")
        return data


# Nackte Server oder Name und Passwort in der Adresse: So sehen weitergereichte Zugänge fremder Leute aus.
BARE_IP = re.compile(r"[\d.]+|.*:.*")
WITH_LOGIN = re.compile(r"(/live)?/[^/]+/[^/]+/\d+(\.(ts|m3u8))?")
SHADY_HOSTS = ("hotiptv",)
GONE_TIMEOUT_S = 6
FREE_TV = "dach"


def shady(url: str) -> bool:
    """Ob eine Adresse nach einem weitergereichten Zugang aussieht statt nach dem Sender selbst."""
    parts = urllib.parse.urlsplit(url)
    host = parts.hostname or ""
    return bool(parts.username or BARE_IP.fullmatch(host) or WITH_LOGIN.fullmatch(parts.path) or any(h in host for h in SHADY_HOSTS))


def gone(url: str) -> bool:
    """Ob es einen Stream sicher nicht mehr gibt. Antwortet er nur gerade nicht, zählt das nicht."""
    try:
        socket.getaddrinfo(urllib.parse.urlsplit(url).hostname, None)
        request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        urllib.request.urlopen(request, timeout=GONE_TIMEOUT_S, context=_ssl_context()).close()
    except socket.gaierror as e:
        return e.errno == socket.EAI_NONAME
    except urllib.error.HTTPError as e:
        return e.code in (404, 410)
    except (OSError, ValueError, http.client.HTTPException):
        pass
    return False


# Eigene Listen-Adressen können Zugangsdaten enthalten.
_write = partial(write, mode=0o600)


def _norm_name(name: str) -> str:
    return NORM.sub("", name.lower())


def _channel_id(pack: str, tvg_id: str, name: str, url: str) -> str:
    key = f"{pack}:{tvg_id or _norm_name(name) or url}"
    return hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]


def parse_m3u(text: str, pack: str, badge: str, color: str, filter_group: str | None = None, default_group: str | None = None) -> tuple[list[dict], str | None]:
    """Liest eine M3U/M3U8-Playlist; gibt (Senderliste, optionale EPG-URL aus dem Header) zurück."""
    channels: list[dict] = []
    epg_url: str | None = None
    pending: dict | None = None
    headers: dict[str, str] = {}

    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("#EXTM3U"):
            attrs = dict(ATTR.findall(line))
            found = attrs.get("url-tvg") or attrs.get("x-tvg-url") or ""
            # Manche Header nennen mehrere URLs mit Komma; die erste reicht als Rückfall.
            first = found.split(",")[0].strip()
            if first.startswith("http"):
                epg_url = first
            continue
        if line.startswith("#EXTINF"):
            attrs = dict(ATTR.findall(line))
            # Der Name steht hinter dem letzten Attribut; auch in Attributen kommen Kommas vor.
            title = line.rpartition('",')[2] if '",' in line else line.partition(",")[2]
            name = (title.strip() or attrs.get("tvg-name", "").strip())
            # Marker aus Free-TV (Ⓖ, Ⓢ, Ⓨ) aus dem Anzeigenamen entfernen, falls vorhanden.
            name = re.sub(r"\s*[ⒼⓈⓎ]+\s*$", "", name).strip()
            group = attrs.get("group-title", "").strip()
            if filter_group and group.lower() != filter_group.lower():
                pending = None
                headers = {}
                continue
            pending = {
                "name": name,
                "tvgId": attrs.get("tvg-id", "").strip(),
                "logo": attrs.get("tvg-logo", "").strip() or None,
                "group": default_group or (group.split(";")[0].strip() if group else badge),
                "pack": pack,
                "badge": badge,
                "color": color,
                "radio": attrs.get("radio", "").lower() == "true" or pack == "radio",
            }
            headers = {}
            continue
        if line.startswith("#EXTVLCOPT:"):
            opt = line[len("#EXTVLCOPT:"):]
            if opt.startswith("http-user-agent="):
                headers["user-agent"] = opt.split("=", 1)[1]
            elif opt.startswith("http-referrer="):
                headers["referrer"] = opt.split("=", 1)[1]
            continue
        if line.startswith("#"):
            continue
        if pending and pending["name"] and line.startswith(("http://", "https://")):
            url = line
            ch = {
                **pending,
                "id": _channel_id(pack, pending["tvgId"], pending["name"], url),
                "url": url,
            }
            if headers:
                ch["headers"] = headers
            channels.append(ch)
        pending = None
        headers = {}

    return channels, epg_url


def _xmltv_ts(raw: str) -> int | None:
    m = XMLTV_TIME.match(raw.strip())
    if not m:
        return None
    dt = datetime.strptime(m.group(1), "%Y%m%d%H%M%S").replace(tzinfo=timezone.utc)
    tz = m.group(2)
    if tz:
        sign = 1 if tz[0] == "+" else -1
        offset = sign * (int(tz[1:3]) * 3600 + int(tz[3:5]) * 60)
        return int(dt.timestamp()) - offset
    return int(dt.timestamp())


def genre_of(words: list[str], seconds: int, episode: bool) -> str | None:
    all_words = ", ".join(words).lower()
    if FILM_S[0] <= seconds <= FILM_S[1] and not episode and not NO_FILM.search(all_words) and (FILM.search(all_words) or STORY.search(all_words)):
        return "film"
    return next((name for name, pattern in GENRES if pattern.search(all_words)), None)


# Was ein Sender zeigt, wenn sein Name es verrät; das gilt vor dem Programm, das oft ungenau oder leer ist.
NAMED = [(name, re.compile(words, re.I)) for name, words in (
    ("news", r"nachrichten|\bnews|euronews|tagesschau|\bn-?tv\b|^welt$|reuters|bloomberg|\bcnni?\b|^bild$|phoenix|france 24|oe24"),
    ("music", r"musi[ck]|\bvevo|schlager|k-?pop|\bxite|deluxe (dance|rap|deutschpop|lounge|winter)|trace urban|metal\.rocks|folx|visualradio|\bhits?\b(?<!action hits)(?<!comedy hits)|smtown|goldstar|stingray"),
    ("kids", r"\bkids?\b|kika|nick(elodeon|toons| jr)|teen nick|teletubbies|pingu|pocoyo|mascha und|fix ?& ?foxi|spongebob|ducktv|supertoons|storyzoo|looloo|lilo\.tv|toons|emily erdbeer|rabbids|barbie|beyblade|moviedome family"),
    ("sport", r"sport|fu(ß|ss)ball|dazn|real madrid|\bfifa|\bnfl\b|tennis|poker|snooker|darts|rally|pr1de|red bull tv|fishing|find the pro"),
    ("film", r"\bfilme?|filmgold|kino(?!der)|\bmovies?|moviesphere|sony one|free comedy|\bdefa\b"),
    ("doc", r"do[ck]u|animals|nature|history|science|(tv|^)\s?space\b|zoo\b|terra mater|curiosity|stadt land kunst|fluss.monster|royalworld|mark rober|motor(magazin| sport)|island vibes|auto bild"),
    ("series", r"\bserien?\b|sitcoms?|krimi|crime|bronco|montalbano|telenovela|anim[ei]|naruto|andromeda|90210|rauchende colts|poldark|herzfrequenz|dhar mann|all romance|zee "),
    ("tv", r"^(df1|tele ?5|ddr tv)\b"),
    ("show", r"\bshows?\b|reality|lifestyle|kitchen|kocht|cooking|jamie oliver|tv food|dating|vibes|fireplace|bares für rares|bob ross|ice pilots|keeping up|people are awesome|comedy central|failarmy|pet collective|stand-up|tv total|swamp people|auction|hgtv|talk|\bmtv\b"),
)]
# So nennen die Senderlisten ihre Gruppen.
GROUPS = {"musik": "music", "sport": "sport", "nachrichten": "news", "kinder / jugend": "kids"}
PACK_KINDS = {"radio": "radio", "music": "music", "news": "news"}
# Ab diesem Anteil am Programm gehört ein Sender zu einer Art.
CLEAR, LIKELY = 0.6, 0.3
# Manche Anbieter nennen jede Sendung „Serie“; ab dieser üblichen Länge sind es Filme.
MOSTLY_FILMS_S = 80 * 60


def kinds_of(channel: dict, shows: list[dict]) -> list[str]:
    """Worunter ein Sender in der Auswahl steht. Das normale Fernsehen steht immer unter „tv“, Musiksender nie."""
    fixed = "radio" if channel.get("radio") else PACK_KINDS.get(channel["pack"]) or GROUPS.get(channel["group"].lower())
    share: dict[str, int] = {}
    for p in shows:
        share[p.get("genre") or ""] = share.get(p.get("genre") or "", 0) + p["stop"] - p["start"]
    whole = sum(share.values())
    share.pop("", None)
    most = max(share, key=share.__getitem__) if share else None
    part = share[most] / whole if most else 0
    named = fixed or next((name for name, pattern in NAMED if pattern.search(channel["name"])), None)
    if channel["pack"] == "dach":
        kind = named or (most if part > CLEAR and most != "show" else None)
        return [kind] if kind in ("music", "radio") else ["tv", kind] if kind and kind != "tv" else ["tv"]
    if most == "series" and median(p["stop"] - p["start"] for p in shows) >= MOSTLY_FILMS_S:
        most = "film"
    kind = named or (most if part > LIKELY else None)
    return [kind] if kind else []


def parse_xmltv(data: bytes, wanted: dict[str, str], now: float | None = None) -> dict[str, list[dict]]:
    """Liest XMLTV (auch gzip-komprimiert) im Stream und behält nur Sendungen der aktiven Sender im Zeitfenster.

    `wanted`: Kennung → Name. Kennt die Programmliste die Kennung nicht, zählt der Name.
    """
    if not wanted:
        return {}
    if data[:2] == b"\x1f\x8b":
        stream = gzip.GzipFile(fileobj=io.BytesIO(data))
    else:
        stream = io.BytesIO(data)

    now = now or time.time()
    lo, hi = int(now - EPG_PAST_S), int(now + EPG_FUTURE_S)
    out: dict[str, list[dict]] = {}
    by_id = {i.lower(): i for i in wanted}
    by_id.update({ALIASES[i.lower()].lower(): i for i in wanted if i.lower() in ALIASES})
    by_name: dict[str, list[str]] = {}
    for i, name in wanted.items():
        by_name.setdefault(_norm_name(name), []).append(i)
    named: dict[str, list[dict]] = {}
    aliases: dict[str, list[str]] = {}

    with stream:
        for _, elem in ET.iterparse(stream, events=("end",)):
            if elem.tag != "programme":
                if elem.tag == "channel":
                    ch_id = elem.attrib.get("id", "")
                    names = {_norm_name(n) for n in (ch_id.rsplit(".", 1)[0], *(d.text or "" for d in elem.findall("display-name")))}
                    aliases[ch_id] = [i for n in names if n for i in by_name.get(n, [])]
                if elem.tag in ("channel", "tv"):
                    elem.clear()
                continue
            ch_raw = elem.attrib.get("channel", "")
            ch_key = by_id.get(ch_raw.lower())
            if ch_key or aliases.get(ch_raw):
                start = _xmltv_ts(elem.attrib.get("start", ""))
                stop = _xmltv_ts(elem.attrib.get("stop", ""))
                if start and stop and stop > lo and start < hi:
                    title = (elem.findtext("title") or "").strip()
                    if title:
                        desc = (elem.findtext("desc") or "").strip()
                        entry = {"start": start, "stop": stop, "title": title}
                        if desc:
                            entry["desc"] = desc[:320]
                        icon = elem.find("icon")
                        if icon is not None and icon.attrib.get("src", "").startswith("https://"):
                            entry["icon"] = icon.attrib["src"]
                        genre = genre_of([c.text or "" for c in elem.findall("category")], stop - start, elem.find("episode-num") is not None)
                        if genre:
                            entry["genre"] = genre
                        if genre == "film":
                            year = (elem.findtext("date") or "")[:4]
                            # 1970 steht dort, wo niemand das Jahr kennt.
                            if year.isdigit() and 1900 < int(year) != 1970:
                                entry["year"] = int(year)
                                entry["director"] = [d.text.strip() for d in elem.findall("credits/director") if (d.text or "").strip()][:4]
                        if ch_key:
                            out.setdefault(ch_key, []).append(entry)
                        else:
                            named.setdefault(ch_raw, []).append(entry)
            elem.clear()

    for ch_raw, items in named.items():
        for ch_key in aliases[ch_raw]:
            out.setdefault(ch_key, items)
    for items in out.values():
        items.sort(key=lambda p: p["start"])
    return out


class Tv:
    def __init__(self, home: str, runtime: str, settings: str):
        self.home = home
        self.config_path = os.path.join(settings, "tv.json")
        self.favorites_path = os.path.join(settings, "tv-favoriten.json")
        self.cache_path = os.path.join(runtime, "tv.json")
        self.epg_path = os.path.join(runtime, "tv-epg.json")
        self.played_path = os.path.join(runtime, "tv-gesehen.json")
        self.last_path = os.path.join(runtime, "tv-zuletzt.json")
        self.dead_path = os.path.join(runtime, "tv-tot.json")
        self.gone_path = os.path.join(runtime, "tv-weg.json")
        self._lock = threading.Lock()
        self._epg_loading = False
        self._epg: tuple[float, dict] = (0, {})
        self._noten = Noten(os.path.join(runtime, "tv-noten.json"))

    def _config(self) -> dict:
        saved = _read(self.config_path, {})
        defaults = [p["id"] for p in PACKS if p["default"]]
        packs = saved.get("packs") if isinstance(saved.get("packs"), list) else defaults
        return {
            "packs": [p for p in packs if any(x["id"] == p for x in PACKS)],
            "customUrl": (saved.get("customUrl") or "").strip(),
            "customEpg": (saved.get("customEpg") or "").strip(),
        }

    def setup(self, packs: list[str] | None = None, custom_url: str | None = None, custom_epg: str | None = None) -> dict:
        """Liest oder speichert aktivierte Pakete und eigene M3U-/EPG-Adressen."""
        cfg = self._config()
        changed = False
        if packs is not None:
            cfg["packs"] = [p for p in packs if any(x["id"] == p for x in PACKS)]
            changed = True
        if custom_url is not None:
            cfg["customUrl"] = custom_url.strip()
            changed = True
        if custom_epg is not None:
            cfg["customEpg"] = custom_epg.strip()
            changed = True
        if changed:
            _write(self.config_path, cfg)
            # Cache ungültig machen, damit der nächste Abruf sofort die neue Auswahl lädt.
            for p in (self.cache_path, self.epg_path):
                if os.path.exists(p):
                    try:
                        os.remove(p)
                    except OSError:
                        pass
        return {
            **cfg,
            "available": [{"id": p["id"], "label": p["label"], "badge": p["badge"]} for p in PACKS],
        }

    def _favorites_list(self) -> list[str]:
        raw = _read(self.favorites_path, [])
        seen: list[str] = []
        for x in raw if isinstance(raw, list) else []:
            if isinstance(x, str) and x not in seen:
                seen.append(x)
        return seen

    def set_favorite(self, channel_id: str, on: bool) -> list[str]:
        favs = self._favorites_list()
        if on and channel_id not in favs:
            favs.append(channel_id)
        elif not on and channel_id in favs:
            favs.remove(channel_id)
        _write(self.favorites_path, favs)
        return favs

    def move_favorite(self, channel_id: str, delta: int) -> list[str]:
        """Verschiebt einen Favoriten in der festen Kanalreihenfolge (delta = -1 vor, +1 zurück)."""
        favs = self._favorites_list()
        if channel_id not in favs:
            return favs
        idx = favs.index(channel_id)
        target = max(0, min(len(favs) - 1, idx + (1 if delta > 0 else -1)))
        if target != idx:
            favs.insert(target, favs.pop(idx))
            _write(self.favorites_path, favs)
        return favs

    def _absorb_last(self):
        """Übernimmt den Sender, auf den der Nutzer beim Zappen in sender.py zuletzt gewechselt hat."""
        info = _read(self.last_path, None)
        if not info or not info.get("channel"):
            return
        played = _read(self.played_path, {})
        ch_id = info["channel"]
        at = int(info.get("at") or time.time())
        if at > played.get(ch_id, 0):
            played[ch_id] = at
            _write(self.played_path, played)
        self._learn_dead(set(info.get("failed") or []), set(info.get("worked") or []))
        try:
            os.remove(self.last_path)
        except OSError:
            pass

    def _learn_dead(self, failed: set[str], worked: set[str]):
        """Merkt sich Sender, die nicht kamen. Lief gar keiner, lag es wohl am Netz."""
        if not worked:
            return
        now = int(time.time())
        dead = {k: v for k, v in _read(self.dead_path, {}).items() if k not in worked and now - v["at"] < DEAD_S}
        for ch_id in failed - worked:
            dead[ch_id] = {"at": now, "times": dead.get(ch_id, {}).get("times", 0) + 1}
        _write(self.dead_path, dead)

    def _dead(self) -> set[str]:
        now = time.time()
        return {k for k, v in _read(self.dead_path, {}).items() if v["times"] >= DEAD_AFTER and now - v["at"] < DEAD_S}

    def _fetch_all_lists(self, cfg: dict) -> tuple[list[dict], list[str], dict[str, str]]:
        """Die Sender, die Adressen der Programmlisten und die Pakete, von denen eine Liste fehlt: Kennung → Name."""
        jobs: list[tuple[dict, dict]] = []
        epg_urls: list[str] = []
        for pack in PACKS:
            if pack["id"] not in cfg["packs"]:
                continue
            for src in pack["sources"]:
                jobs.append((pack, src))
            if pack.get("epg"):
                epg_urls += pack["epg"] if isinstance(pack["epg"], list) else [pack["epg"]]
        if cfg["customUrl"]:
            custom_pack = {"id": "custom", "label": "Eigene Liste", "badge": "Eigene", "color": "#475569"}
            jobs.append((custom_pack, {"url": cfg["customUrl"], "group": "Eigene Liste"}))
            if cfg["customEpg"]:
                epg_urls.append(cfg["customEpg"])

        def load_one(item):
            pack, src = item
            try:
                text = src.get("text") or _download(src["url"]).decode("utf-8", "replace")
                found, header_epg = parse_m3u(text, pack["id"], pack["badge"], pack["color"], src.get("filter_group"), src.get("group"))
                return pack, ([c for c in found if pack["id"] != FREE_TV or not shady(c["url"])], header_epg), None
            except (OSError, ValueError, http.client.HTTPException) as e:
                # Ohne Adresse: in eigenen Listen stecken oft Zugangsdaten.
                print(f"tv list {pack['id']}: {type(e).__name__}", file=sys.stderr, flush=True)
                return pack, ([], None), pack["label"]

        all_channels: list[dict] = []
        failed: dict[str, str] = {}
        seen_by_pack: dict[str, set[str]] = {}
        lost = set(_read(self.gone_path, []))
        free_tv: list[str] = []

        with ThreadPoolExecutor(max_workers=min(6, max(1, len(jobs)))) as pool:
            for pack, (found, header_epg), err in pool.map(load_one, jobs):
                if err:
                    failed[pack["id"]] = err
                    continue
                if header_epg and pack["id"] == "custom" and not cfg["customEpg"]:
                    epg_urls.append(header_epg)
                seen = seen_by_pack.setdefault(pack["id"], set())
                if pack["id"] == FREE_TV:
                    free_tv += [ch["url"] for ch in found]
                for ch in found:
                    if ch["url"] in lost:
                        continue
                    # Innerhalb desselben Pakets doppelte Sender (z. B. Kodinerds + Free-TV) weglassen.
                    keys = {k for k in (ch["tvgId"].lower(), "name:" + _norm_name(ch["name"])) if k not in ("", "name:")}
                    if keys & seen:
                        continue
                    seen |= keys
                    all_channels.append(ch)

        # Nur beim freien Fernsehen: Pluto und Samsung laufen über einen Verteiler, der viele Anfragen abweist.
        threading.Thread(target=lambda: self._learn_gone(free_tv), daemon=True).start()
        return all_channels, list(dict.fromkeys(epg_urls)), failed

    def _learn_gone(self, urls: list[str]):
        """Merkt sich für das nächste Laden, welche Adressen es nicht mehr gibt. Das dauert, darum wartet niemand darauf."""
        with ThreadPoolExecutor(max_workers=4) as pool:
            lost = [url for url, away in zip(urls, pool.map(gone, urls), strict=True) if away]
        # Fehlt angeblich die Hälfte, liegt es am eigenen Netz.
        if len(lost) * 2 <= len(urls):
            _write(self.gone_path, lost)

    def _refresh_epg_async(self, epg_urls: list[str], channels: list[dict]):
        if self._epg_loading or not epg_urls:
            return
        wanted = {ch["tvgId"] or ch["id"]: ch["name"] for ch in channels}
        if not wanted:
            return
        self._epg_loading = True

        def worker():
            try:
                merged: dict[str, list[dict]] = {}
                failed = False
                for url in epg_urls:
                    try:
                        raw = _download(url)
                        parsed = parse_xmltv(raw, wanted)
                        for k, progs in parsed.items():
                            if k not in merged or len(progs) > len(merged[k]):
                                merged[k] = progs
                    except Exception as e:
                        failed = True
                        print(f"tv epg: {type(e).__name__}", file=sys.stderr, flush=True)
                if merged:
                    now = int(time.time())
                    if failed:
                        # Was die fehlende Liste zuletzt wusste, gilt weiter; es reicht Tage voraus.
                        for k, progs in _read(self.epg_path, {}).get("programmes", {}).items():
                            if k in wanted and k not in merged and (ahead := [p for p in progs if p["stop"] > now - EPG_PAST_S]):
                                merged[k] = ahead
                    _write(self.epg_path, {"at": now - EPG_MAX_AGE_S + RETRY_S if failed else now, "version": EPG_VERSION, "programmes": merged})
                self._learn_ratings(merged)
            finally:
                self._epg_loading = False

        threading.Thread(target=worker, daemon=True).start()

    def _learn_ratings(self, programmes: dict[str, list[dict]]):
        """Noten für die Filme, die noch kommen, die nächsten zuerst."""
        now = time.time()
        self._noten.learn(sorted((p for shows in programmes.values() for p in shows if p.get("year") and p["stop"] > now), key=lambda p: p["start"]))

    def _told(self, show: dict) -> dict:
        """Eine Sendung, wie die Oberfläche sie braucht, mit Note statt Regie."""
        told = {k: v for k, v in show.items() if k != "director"}
        rating = self._noten.of(show)
        return {**told, "rating": rating} if rating else told

    def _epg_map(self) -> dict[str, list[dict]]:
        """Das Programm aller Sender; mehrere MB, darum nur nach einer Änderung neu gelesen."""
        try:
            changed = os.stat(self.epg_path).st_mtime
        except OSError:
            return {}
        if changed != self._epg[0]:
            self._epg = (changed, _read(self.epg_path, {}).get("programmes", {}))
        return self._epg[1]

    def _now_next(self, tvg_id: str, epg: dict[str, list[dict]], now: int) -> tuple[dict | None, dict | None]:
        if not tvg_id or tvg_id not in epg:
            return None, None
        progs = epg[tvg_id]
        current = next((p for p in progs if p["start"] <= now < p["stop"]), None)
        nxt = next((p for p in progs if p["start"] >= (current["stop"] if current else now)), None)
        return current, nxt

    def _attach_state(self, channels: list[dict]) -> list[dict]:
        self._absorb_last()
        fav_list = self._favorites_list()
        # Denselben Sender gibt es oft in zwei Paketen, aber nur in einem mit brauchbarem Programm.
        kinds = {c["id"]: kinds_of(c, self._epg_map().get(c.get("tvgId") or c["id"], [])) for c in channels}
        twins = {_norm_name(c["name"]): kinds[c["id"]] for c in channels if kinds[c["id"]] and c["pack"] != "dach"}
        fav_pos = {cid: i + 1 for i, cid in enumerate(fav_list)}
        played = _read(self.played_path, {})
        dead = self._dead()
        epg = self._epg_map()
        now = int(time.time())
        out = []
        for ch in channels:
            pos = fav_pos.get(ch["id"])
            if ch["id"] in dead and pos is None:
                continue
            current, nxt = self._now_next(ch.get("tvgId") or ch["id"], epg, now)
            item = {
                "id": ch["id"],
                "name": ch["name"],
                "logo": ch.get("logo"),
                "group": ch["group"],
                "pack": ch["pack"],
                "badge": ch["badge"],
                "color": ch["color"],
                "radio": bool(ch.get("radio")),
                "kinds": kinds[ch["id"]] or twins.get(_norm_name(ch["name"]), []),
                "favorite": pos is not None,
                "favOrder": pos,
                "last": played.get(ch["id"], 0),
            }
            if item["radio"]:
                item["band"] = band_of(ch["name"])
            if current and GONE.search(current["title"]):
                continue
            if current:
                item["now"] = self._told(current)
            if nxt:
                item["next"] = self._told(nxt)
            out.append(item)
        return out

    def channels(self, cached: bool, force: bool = False) -> dict:
        cfg = self._config()
        enabled = bool(cfg["packs"] or cfg["customUrl"])
        known = _read(self.cache_path, {})
        now = time.time()
        fresh_list = known.get("channels", [])
        stale = force or not fresh_list or (now - known.get("at", 0) > LIST_MAX_AGE_S)
        error: str | None = None

        if not enabled:
            return {"set": False, "channels": []}

        if not cached and stale:
            with self._lock:
                found, epg_urls, failed = self._fetch_all_lists(cfg)
                if found:
                    at = full = int(now)
                    if failed:
                        at, full = int(now - LIST_MAX_AGE_S + RETRY_S), known.get("full", known.get("at", 0))
                        if now - full < KEEP_S:
                            there = {c["id"] for c in found} | {(c["pack"], _norm_name(c["name"])) for c in found}
                            found += [c for c in known.get("channels", []) if c["pack"] in failed and not {c["id"], (c["pack"], _norm_name(c["name"]))} & there]
                            epg_urls = list(dict.fromkeys([*epg_urls, *known.get("epgUrls", [])]))
                    fresh_list = found
                    known = {"at": at, "full": full, "channels": found, "epgUrls": epg_urls}
                    _write(self.cache_path, known)
                if failed and not found:
                    error = "Die IPTV-Listen konnten nicht geladen werden."
                elif failed:
                    error = f"Teilweise nicht erreichbar: {', '.join(dict.fromkeys(failed.values()))}"

        stored = _read(self.epg_path, {})
        epg_age = now - stored.get("at", 0) if stored.get("version") == EPG_VERSION else now
        if not cached and fresh_list and (force or epg_age > EPG_MAX_AGE_S):
            self._refresh_epg_async(known.get("epgUrls", []), fresh_list)

        answer = {"set": True, "channels": self._attach_state(fresh_list)}
        if error:
            answer["error"] = error
        return answer

    def guide(self, ids: list[str]) -> dict:
        """Das Programm dieser Sender; die Übersicht fragt nur, was sie gerade zeigt."""
        epg = self._epg_map()
        keys = {c["id"]: c.get("tvgId") or c["id"] for c in _read(self.cache_path, {}).get("channels", [])}
        return {i: [self._told(p) for p in epg.get(keys.get(i, ""), [])] for i in ids}

    def station(self, channel_id: str) -> dict:
        """Ein Sender samt Adresse, für das Radio."""
        ch = next((c for c in _read(self.cache_path, {}).get("channels", []) if c["id"] == channel_id), None)
        if not ch:
            raise Fehler("Diesen Sender gibt es nicht mehr.")
        return ch

    def channel_details(self, channel_id: str) -> dict:
        ch = self.station(channel_id)
        self._absorb_last()
        fav_list = self._favorites_list()
        fav_order = (fav_list.index(ch["id"]) + 1) if ch["id"] in fav_list else None
        epg = self._epg_map().get(ch.get("tvgId") or ch["id"], [])
        now = int(time.time())
        upcoming = [self._told(p) for p in epg if p["stop"] > now][:12]
        current = upcoming[0] if upcoming and upcoming[0]["start"] <= now else None
        later = upcoming[1:] if current else upcoming
        return {
            "id": ch["id"],
            "name": ch["name"],
            "logo": ch.get("logo"),
            "group": ch["group"],
            "pack": ch["pack"],
            "badge": ch["badge"],
            "color": ch["color"],
            "radio": bool(ch.get("radio")),
            "favorite": fav_order is not None,
            "favOrder": fav_order,
            "favTotal": len(fav_list),
            "now": current,
            "schedule": later,
        }

    def launch(self, channel_id: str, queue_ids: list[str] | None = None) -> dict:
        """Startbefehl für sender.py samt Senderliste zum direkten Umschalten im Player."""
        known = _read(self.cache_path, {}).get("channels", [])
        by_id = {c["id"]: c for c in known}
        ch = by_id.get(channel_id)
        if not ch:
            raise Fehler("Diesen Sender gibt es nicht mehr.")

        # Reihenfolge zum Zappen: die gerade angezeigte Auswahl, sonst alle geladenen Sender.
        ordered = [by_id[i] for i in (queue_ids or []) if i in by_id]
        if not ordered or ch["id"] not in {c["id"] for c in ordered}:
            ordered = known
        index = next((i for i, c in enumerate(ordered) if c["id"] == ch["id"]), 0)

        epg = self._epg_map()
        now = int(time.time())
        compact = []
        for c in ordered:
            entry = {
                "id": c["id"],
                "name": c["name"],
                "url": c["url"],
                "group": c["group"],
                "badge": c["badge"],
                "radio": bool(c.get("radio")),
            }
            if c.get("headers"):
                entry["headers"] = c["headers"]
            if (c.get("logo") or "").startswith("https://"):
                entry["logo"] = c["logo"]
            progs = epg.get(c.get("tvgId") or c["id"], [])
            entry["programme"] = [{k: v for k, v in self._told(p).items() if k != "year" and (k != "icon" or v.startswith("https://"))} for p in progs if p["stop"] > now - PLAYER_PAST_S and p["start"] < now + PLAYER_AHEAD_S]
            compact.append(entry)

        # Zuletzt geschaut sofort merken.
        played = _read(self.played_path, {})
        played[ch["id"]] = now
        _write(self.played_path, played)

        # Senderliste über eine Datei übergeben, damit die Kommandozeile kurz bleibt.
        playlist_file = os.path.join(os.path.dirname(self.cache_path), "tv-start.json")
        _write(playlist_file, {"index": index, "channels": compact, "result": self.last_path, "logos": os.path.join(os.path.dirname(self.cache_path), "tv-logos")})

        logo = ch.get("logo") if (ch.get("logo") or "").startswith("https://") else None
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sender.py")
        return {
            "job": {"argv": ["/usr/bin/python3", script, playlist_file], "env": {}, "cwd": self.home, "key": f"tv:{ch['id']}", "played": self.played_path},
            "art": {"cover": logo, "hero": logo},
        }
