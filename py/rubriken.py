"""Die Mediathek nach Themen: Reihen, Serien und Videos direkt von ARD und ZDF, dazu ARTE, Pluto TV, Red Bull TV, ServusTV und SRF (quellen.py).

Die Schnittstellen sind öffentlich, aber nicht versprochen. Antworten sie nicht, bleibt das zuletzt Gelesene stehen,
und die Ansicht „Von A bis Z“ kommt weiter von MediathekViewWeb (mediathek.py).
"""
import base64
import json
import os
import re
import sys
import threading
import time
import urllib.parse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from zoneinfo import ZoneInfo

from ablage import read as _read, write as _write
from konsolen import Fehler
from mediathek import Mediathek
from quellen import Arte, Pluto, RedBull, Servus, Srf
from titel import ID, POSTER, TILE, WIDE, _age, _get, _iso, _key, _plain, _title, _try

ARD = "https://api.ardmediathek.de/page-gateway/"
ZDF = "https://zdf-prod-futura.zdf.de/mediathekV2/document/"
PAGE_AGE_S = 30 * 60
# Antwortet ARD oder ZDF nicht, bleibt die Seite von vorher so lange stehen.
KEEP_PAGE_S = 24 * 3600
SERIES_AGE_S = 10 * 60
BERLIN = ZoneInfo("Europe/Berlin")
ROW_MAX, ROWS_MAX, ROW_MIN = 40, 24, 3
SOON_S = 14 * 24 * 3600
# So lange gilt eine Folge als neu.
FRESH_S = 14 * 24 * 3600
EPISODES_MAX = 200

# Je Bereich: Seiten der ARD, Seiten des ZDF, die übrigen Quellen, was hineingehört und wie lang es mindestens ist.
AREAS = {
    "filme": (["filme"], ["filme-104"], ["arte", "pluto", "servus"], {"film"}, 55 * 60),
    "serien": (["serien"], ["serien-100", "krimi-102"], ["arte", "pluto"], {"series"}, 0),
    "dokus": (["dokus"], ["doku-wissen-104"], ["arte", "pluto", "redbull", "servus", "srf"], {"film", "series"}, 10 * 60),
    "sport": (["sport"], ["sport-106"], ["redbull", "servus", "pluto"], {"film", "series"}, 2 * 60),
    "kinder": (["kinderfamilie"], ["zdftivi-fuer-kinder-100"], ["arte", "pluto"], {"film", "series"}, 4 * 60),
    "shows": (["shows_comedy"], ["comedy-102"], ["pluto"], {"film", "series"}, 15 * 60),
    "nachrichten": (["tagesschau"], ["app-sendungen-cluster-100", "politik-gesellschaft-102"], [], {"film", "series"}, 90),
}
OTHERS = ("arte", "pluto", "redbull", "servus")
# Reihen, die bei mehreren Sendern dasselbe meinen, werden eine; die Reihenfolge hier ist auch die auf der Seite.
SAME = {
    "filme": [
        ("Neu dabei", r"^neu |aktuelle filme"), ("Gerade beliebt", r"beliebte filme"), ("Komödien", r"komödie"), ("Krimis und Thriller", r"krimi|thriller|spannende filme"),
        ("Dramen", r"^dram"), ("Romantisch", r"romantisch"), ("Klassiker und Kultfilme", r"klassiker"), ("Für die ganze Familie", r"familie"),
    ],
    "serien": [("Top-Serien", r"top-serien"), ("Krimiserien", r"krimi|crime|soko"), ("Internationale Serien", r"international"), ("Dramen", r"^drama"), ("Zum Lachen", r"comedy|dramedy")],
    "dokus": [
        ("Neu dabei", r"^neu "), ("Gerade beliebt", r"beliebte dokus"), ("Spannende Dokus und Reportagen", r"dokus und reportagen"), ("Dokuserien", r"dokuserien$"),
        ("Tiere und Natur", r"tiere"), ("Geschichte", r"^geschichte"), ("Wissen", r"^wissen"), ("Reisen", r"^reise"), ("Menschen", r"^menschen"), ("True Crime", r"true crime"),
        ("Kultur", r"^kultur"), ("Sport", r"^sport"),
    ],
    "sport": [
        ("Aktuell im Fokus", r"aktuell im fokus"), ("Extremsport", r"actionsport|extremsport"), ("Motorsport", r"motorsport|motogp|formel"), ("Wintersport", r"wintersport"), ("Red Bull TV", r"^red bull"),
        ("Sport-Dokus", r"sport-?dokus"), ("Sportserien", r"doku-serien"), ("Ganze Spiele und Wettkämpfe", r"re-live"), ("Sendungen", r"sportschau|sport-sendungen"), ("Legenden und Archiv", r"legenden|sportgeschichte|retro"),
    ],
    "kinder": [("Kindersendungen", r"kindersendungen|unsere tipps"), ("Filme und Märchen", r"filme|märchen"), ("Zeichentrick", r"zeichentrick|animation"), ("Für die Kleinsten", r"vorschul|kleinkinder|gute-nacht")],
    "shows": [("Beliebt", r"best-of"), ("Comedy und Satire", r"^comedy|satire|stand-?up"), ("Talk", r"talk")],
    "nachrichten": [],
}
# Filme von früher stehen nur noch unter den Klassikern; ist das Jahr unbekannt, bleiben sie.
OLD_YEAR, CLASSICS = 1990, "Klassiker und Kultfilme"
# Was Pluto TV selbst auswählt, steht zwischen den anderen Sendern, der Rest dahinter.
PLUTO_PICKS = ("Gerade beliebt", "Neu dabei", CLASSICS)
# Fußball bleibt beim Sport und bei den Dokus draußen; gesucht findet man ihn weiter.
FOOTBALL_ROW = re.compile(r"fu(?:ß|ss)ball|(?<!handball-)bundesliga|\bdfb|bolzplatz|champions league", re.I)
FOOTBALL = re.compile(r"fu(?:ß|ss)ball|football|soccer|(?<!handball-)bundesliga|\bdfb|\bfc\b|\bbvb\b|\bzwwdf\b|champions league|premier league|regionalliga|spieltag|nationalelf|torwart|\bkick(?:en|er|ers)\b|werder bremen|holstein kiel|real madrid|bundestrainer|groundho|hoeneß|neymar|\bmessi\b|ronaldo|maradona|kimmich|matthäus|netzer|seeler|herberger|fritz walter|philipp lahm|frings|odonkor|özil|gerland|streich\b", re.I)
# So alt darf ein Video beim Sport sein, bevor es hinter das Neuere rückt.
SPORT_FRESH_S = 365 * 24 * 3600
# Trailer, Ausschnitte, Fassungen für Ohr oder Hand und Werbung für andere Seiten.
NO_ROW = re.compile(r"trailer|rubriken|livestream|live schauen|originalversion|clips|^sport ·|unbesorgt|barrierefrei|gebärden|könnte dich", re.I)
NO_TITLE = re.compile(r"audiodeskription|gebärdensprache|hörfassung|originalversion|\(ov\)|\bomu\b|klare sprache|\|\s?OT$|^ES: |^podcast|^trailer|\btrailer$|^teaser\b", re.I)
NUMBER = re.compile(r"\s*\(?\bS(\d{1,4})\s*/\s*E(\d{1,4})\)?", re.I)
EPISODE = re.compile(r"^(?:Folge|Episode|Teil)\s+(\d{1,4})\s*(?:[:·|–-]\s*|$)", re.I)
TAIL = re.compile(r"\s*\((?:Vorab|FSK ?\d+|mit Untertitel|UT)\)", re.I)


def _german(text) -> int:
    """„31.12.2026 21:45“ in deutscher Zeit."""
    try:
        return int(datetime.strptime(str(text), "%d.%m.%Y %H:%M").replace(tzinfo=BERLIN).timestamp())
    except ValueError:
        return 0


MONTHS = ("januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember")


def _named_day(title: str) -> int:
    """„heute journal vom 30. Dezember 2026“: Bei manchen Sendungen steht das Datum nur im Namen."""
    found = re.search(r"(\d{1,2})\. (\w+) (20\d\d)", title)
    if not found or found[2].lower() not in MONTHS:
        return 0
    try:
        return int(datetime(int(found[3]), MONTHS.index(found[2].lower()) + 1, int(found[1]), 19, tzinfo=BERLIN).timestamp())
    except ValueError:
        return 0


def _story(text) -> str:
    """Die ARD stellt „Spielfilm USA 2018“ als eigenen Absatz voran; hier soll es gleich losgehen."""
    parts = [p for p in re.split(r"\n\s*\n", str(text or "")) if p.strip()]
    if len(parts) > 1 and len(parts[0]) < 120 and not parts[0].rstrip().endswith((".", "!", "?")):
        parts = parts[1:]
    return _plain(" ".join(parts))


def _split(text: str) -> tuple[str, str]:
    """„Green Book | Tragikomödie“ in Titel und Zusatz."""
    name, _, rest = TAIL.sub("", text).partition(" | ")
    return NUMBER.sub("", name).strip(" ·|-–"), rest.strip()


# ---------- ARD ----------

def _ard_picture(images: dict, names: tuple, width: int) -> str:
    for name in names:
        src = ((images or {}).get(name) or {}).get("src") or ""
        if src.startswith("https://"):
            return src.replace("{width}", str(width))
    return ""


def _from_ard(raw: dict) -> dict | None:
    target = ((raw.get("links") or {}).get("target") or {})
    item = target.get("urlId") or target.get("id") or ""
    asset = raw.get("coreAssetType")
    name = raw.get("longTitle") or raw.get("shortTitle") or raw.get("mediumTitle") or ""
    if not ID.fullmatch(item) or NO_TITLE.search(name):
        return None
    images = raw.get("images") or {}
    common = {
        "sender": (raw.get("publicationService") or {}).get("name") or "ARD",
        "poster": _ard_picture(images, ("aspect3x4",), POSTER),
        "tile": _ard_picture(images, ("aspect16x9", "aspect16x7", "aspect1x1"), TILE),
        "picture": _ard_picture(images, ("aspect16x9", "aspect16x7"), WIDE),
    }
    if raw.get("type") == "show" or asset in ("SEASON_SERIES", "INFINITE_SERIES", "SINGLE"):
        title, line = _split(raw.get("shortTitle") or name)
        return _title(f"ard-serie:{item}", kind="series", title=title, line=line, seasons=len(raw.get("availableSeasons") or []), endless=asset == "INFINITE_SERIES", **common)
    if asset != "EPISODE" or not raw.get("duration"):
        return None
    show = raw.get("show") or {}
    number = NUMBER.search(name)
    counted = EPISODE.match(name)
    title, line = _split(name)
    title = (EPISODE.sub("", title) or title) if number or counted else title
    show_title = _plain(show.get("title"))
    return _title(
        f"ard:{item}", year=_made(re.sub(r"\+\+\+.*", "", str(show.get("descriptionSeo") or "")) if str(show.get("descriptionSeo") or "").startswith("Spielfilm") else "", *(x.get("producerName") for x in images.values() if isinstance(x, dict))), title=title, line=line, duration=int(raw["duration"]), until=_iso(raw.get("availableTo")), date=_iso(raw.get("broadcastedOn")), fsk=_age(raw.get("maturityContentRating")),
        season=int(number[1]) if number else 0, episode=int(number[2]) if number else int(counted[1]) if counted else 0,
        show=f"ard-serie:{_urlid(show['id'])}" if show.get("id") else "", showTitle=show_title,
        showPoster=_ard_picture(show.get("images"), ("3x4",), POSTER), showTile=_ard_picture(show.get("images"), ("16x9",), TILE), showPicture=_ard_picture(show.get("images"), ("16x9",), WIDE), **common,
    )


def _urlid(crid: str) -> str:
    """Die Adresse einer Sendung ist ihre Kennung in Base64, ohne Füllzeichen."""
    return base64.urlsafe_b64encode(crid.encode("utf-8")).decode().rstrip("=")


def _ard_rows(name: str) -> list[dict]:
    rows = []
    for w in _get(f"{ARD}pages/ard/editorial/{name}?embedded=true").get("widgets") or []:
        if w.get("type") in ("gridlist", "extended_gridlist", "stage"):
            rows.append({"title": _plain(w.get("title")), "titles": [x for x in map(_from_ard, w.get("teasers") or []) if x]})
    return rows


# ---------- ZDF ----------

def _zdf_picture(images: dict, ratio: float, width: int) -> str:
    """Das Bild, das der Form am nächsten kommt und mindestens so breit ist wie gewünscht."""
    found = [x for x in (images or {}).values() if isinstance(x, dict) and x.get("width") and x.get("height") and str(x.get("url", "")).startswith("https://")]
    if not found:
        return ""
    off = min(abs(x["width"] / x["height"] / ratio - 1) for x in found)
    shaped = [x for x in found if abs(x["width"] / x["height"] / ratio - 1) <= off + 0.02]
    big = [x for x in shaped if x["width"] >= width]
    return (min(big, key=lambda x: x["width"]) if big else max(shaped, key=lambda x: x["width"]))["url"]


def _from_zdf(raw: dict) -> dict | None:
    item, kind = raw.get("id") or "", raw.get("contentType")
    title = TAIL.sub("", _plain(raw.get("titel")))
    if not ID.fullmatch(item) or not title or NO_TITLE.search(title):
        return None
    # `image` zeigt das Bild ohne den Schriftzug, `teaserBild` gibt es immer.
    images = raw.get("image") or raw.get("teaserBild") or {}
    common = {
        "title": title, "text": _plain(raw.get("textLong") or raw.get("beschreibung")), "sender": raw.get("channel") or "ZDF",
        "poster": _zdf_picture(images, 3 / 4, 400), "tile": _zdf_picture(images, 16 / 9, TILE), "picture": _zdf_picture(images, 16 / 9, WIDE),
    }
    if kind == "brand":
        return _title(f"zdf-serie:{item}", kind="series", **common)
    if kind != "episode" or not raw.get("hasVideo", True) or not raw.get("length"):
        return None
    brand = raw.get("brandId") or ""
    show_title = _plain(raw.get("brandTitle") or raw.get("headline"))
    return _title(
        f"zdf:{item}", year=_age(((raw.get("contentAttributes") or {}).get("productionYear") or {}).get("title")), duration=int(raw["length"]), until=_german(raw.get("timetolive")), date=_german(raw.get("visibleFrom")) or _named_day(title), fsk=_age(raw.get("fsk")),
        season=_age(raw.get("seasonNumber")), episode=_age(raw.get("episodeNumber")), show=f"zdf-serie:{brand}" if ID.fullmatch(brand) else "", showTitle=show_title, **common,
    )


def _zdf_rows(name: str) -> list[dict]:
    return [
        {"title": _plain(c.get("name")), "titles": [x for x in map(_from_zdf, c.get("teaser") or []) if x]}
        for c in _get(ZDF + name).get("cluster") or [] if c.get("name")
    ]


# ---------- Ordnen ----------

def _slim(title: dict) -> dict:
    """Die Bilder der Sendung braucht nur das Ordnen."""
    return {k: v for k, v in title.items() if not k.startswith("show") or k in ("show", "showTitle")}


def _word(title: str) -> str:
    return re.sub(r"[^a-z0-9äöüß]+", "", title.lower())


def _once(titles: list[dict], show: str = "") -> list[dict]:
    """Jeden Titel nur einmal, auch wenn ihn beide Sender haben. `show`: Was nur wie die Sendung heißt, ist jeden Tag eine andere Ausgabe."""
    seen, out = set(), []
    for t in titles:
        issue = show and not t["episode"] and _word(t["title"]) == _word(show)
        mine = {t["id"], (_word(t["title"]), t["season"], t["episode"], t["kind"], datetime.fromtimestamp(t["date"], BERLIN).date() if issue else None)}
        if not mine & seen:
            seen |= mine
            out.append(t)
    return out


def _mixed(lists: list[list[dict]]) -> list[dict]:
    """Reißverschluss, damit kein Sender die Reihe anführt."""
    out = []
    for i in range(max(map(len, lists), default=0)):
        out += [x[i] for x in lists if i < len(x)]
    return out


def _has_ads(titles: list[dict]) -> bool:
    """Was Werbung zeigt, soll keine Reihe anführen."""
    return bool(titles) and titles[0]["ref"].startswith("pluto")


def _row_name(title: str) -> str:
    """„Geschichte | Reise in die Vergangenheit“ heißt hier nur „Geschichte“."""
    return re.split(r"\s+[|I]\s+", title)[0].strip()


def _made(*texts) -> int:
    """Das Jahr aus „Spielfilm USA 2018“ oder „Orion Pictures 1986“. Im Fließtext wäre es oft das der Handlung."""
    found = [int(y) for text in texts for y in re.findall(r"\b(19[2-9]\d|20\d\d)\b", str(text or ""))]
    return min(found, default=0)


def _closing_year(text: str) -> int:
    """Manchmal steht das Jahr nur am Ende der Beschreibung: „Film-noir-Erfolg von Billy Wilder (1950)“."""
    found = re.search(r"\((19[2-9]\d|20\d\d)\)\s*$", text or "")
    return int(found[1]) if found else 0


def _football(t: dict, deep: bool) -> bool:
    """`deep`: auch in der Beschreibung; außerhalb des Sports ist Fußball dort oft nur ein Nebensatz."""
    return bool(FOOTBALL.search(f"{t['title']} {t['line']} {t['showTitle']}") or (deep and FOOTBALL_ROW.search(t["text"])))


def _picked(area: str, sources: list[list[dict]], sports: bool) -> tuple[set[str], set[str]]:
    """Was Pluto TV selbst empfiehlt und was ein Sender unter Fußball führt."""
    good = {t["ref"] for rows in sources for r in rows if r["title"] in PLUTO_PICKS for t in r["titles"] if t["ref"].startswith("pluto")} if area == "filme" else set()
    ball = {t["ref"] for rows in sources for r in rows if FOOTBALL_ROW.search(r["title"]) for t in r["titles"]} if sports else set()
    return good, ball


def _only_show(titles: list[dict]) -> dict | None:
    """Die Sendung, wenn fast alle Videos zu ihr gehören."""
    videos = [t for t in titles if t["kind"] == "film" and t["show"]]
    if len(videos) < ROW_MIN:
        return None
    show, count = Counter(t["show"] for t in videos).most_common(1)[0]
    if count < 0.8 * len(titles):
        return None
    first = next(t for t in videos if t["show"] == show)
    return _title(show, kind="series", title=first["showTitle"], sender=first["sender"], poster=first["showPoster"], tile=first["showTile"] or first["tile"], picture=first["showPicture"] or first["picture"])


def arrange(area: str, sources: list[list[dict]], now: float) -> tuple[list[dict], dict[str, list[dict]]]:
    """Aus den Seiten der Sender die Reihen eines Bereichs, dazu die Folgen der Sendungen, die nur noch eine Kachel sind."""
    _, _, _, kinds, shortest = AREAS[area]
    # Ohne Längenangabe sind es Aufzeichnungen ganzer Wettkämpfe. Bei den Kindern bleibt draußen, was erst ab 12 ist.
    sports = area in ("sport", "dokus")
    good, ball = _picked(area, sources, sports)
    old = lambda t: area == "filme" and 0 < (t.get("year") or _closing_year(t["text"])) < OLD_YEAR
    fits = lambda t: not NO_TITLE.search(t["title"]) and not (sports and (t["ref"] in ball or t["show"] in ball or _football(t, area == "sport"))) and t["kind"] in kinds and (t["kind"] == "series" or not t["duration"] or t["duration"] >= shortest) and (area != "kinder" or t["fsk"] < 12)
    merged: dict[str, list[list[dict]]] = {name: [] for name, _ in SAME[area]}
    alone: list[dict] = []
    parts: dict[str, list[dict]] = {}
    for i in range(max(map(len, sources), default=0)):
        for rows in sources:
            if i >= len(rows) or NO_ROW.search(rows[i]["title"]) or (sports and FOOTBALL_ROW.search(rows[i]["title"])):
                continue
            name = _row_name(rows[i]["title"])
            same = name if name in merged else next((n for n, pattern in SAME[area] if re.search(pattern, rows[i]["title"], re.I)), name)
            titles = [t for t in rows[i]["titles"] if fits(t) and (same == CLASSICS or not old(t)) and (not t["until"] or t["until"] > now)]
            # Eine Reihe aus lauter Folgen derselben Sendung wird zu deren Kachel.
            if show := _only_show(titles):
                alone.append(show)
                parts[show["ref"]] = [_slim(t) for t in titles if t["show"] == show["ref"]]
            else:
                merged.setdefault(next((n for n in merged if n.lower() == same.lower()), same), []).append(titles)
    if alone and "Sendungen" in merged:
        merged["Sendungen"].append(alone)
    elif "series" in kinds and alone:
        merged = {"Sendungen": [alone], **merged} if area == "nachrichten" else {**dict(list(merged.items())[:3]), "Sendungen": [alone], **dict(list(merged.items())[3:])}
    def order(name: str, titles: list[dict]) -> list[dict]:
        if area == "filme":
            return sorted(titles, key=lambda t: t["ref"].startswith("pluto") and t["ref"] not in good)
        if area == "sport" and not name.startswith("Legenden"):
            return sorted(titles, key=lambda t: 0 < t["date"] < now - SPORT_FRESH_S)
        return titles

    rows = [{"id": name, "title": name, "titles": order(name, _once(_mixed(sorted(lists, key=_has_ads))))} for name, lists in merged.items()]
    rows = [r for r in rows if len(r["titles"]) >= ROW_MIN]
    every = _once([t for r in rows for t in r["titles"]])
    extra = []
    if area == "nachrichten":
        # Von jeder Sendung die neueste Ausgabe.
        latest, shows = [], set()
        for t in sorted((t for t in [*every, *(e for titles in parts.values() for e in titles)] if t["kind"] == "film" and t["date"] > now - 3 * 24 * 3600), key=lambda t: -t["date"]):
            show = _word(t["showTitle"]) or t["id"]
            if show not in shows:
                shows.add(show)
                latest.append(t)
        extra.append({"id": "aktuell", "title": "Die neuesten Ausgaben", "titles": latest})
    elif "film" in kinds:
        leaving = sorted((t for t in every if t["kind"] == "film" and not old(t) and now < t["until"] < now + SOON_S), key=lambda t: t["until"])
        extra.append({"id": "bald-weg", "title": "Nicht mehr lange da", "titles": leaving})
        rows = [r for r in rows if not r["title"].startswith("Nicht mehr lange")]
    at = 0 if area == "nachrichten" else min(2, len(rows))
    rows[at:at] = [r for r in extra if len(r["titles"]) >= ROW_MIN]
    return [{**r, "titles": [_slim(t) for t in r["titles"][:ROW_MAX]]} for r in rows[:ROWS_MAX]], parts


class Rubriken:
    def __init__(self, home: str, runtime: str, settings: str, mediathek: Mediathek | None = None):
        self.mediathek = mediathek or Mediathek(home, runtime, settings)
        self.mediathek.launch_title = self.launch
        self.dirs = [home, runtime, settings]
        self.pages_path = os.path.join(runtime, "mediathek-seiten.json")
        self.marked_path = os.path.join(settings, "mediathek-merkliste.json")
        self.lock = threading.Lock()
        self.pages: dict[str, dict] = _read(self.pages_path, {})
        self.others = {"arte": Arte(), "pluto": Pluto(runtime, self.mediathek.shared), "redbull": RedBull(), "servus": Servus(), "srf": Srf(self.mediathek, self._as_title)}
        self.seen_series: dict[str, tuple[float, dict]] = {}

    # ---------- Seiten ----------

    def _read_page(self, area: str, held: dict) -> tuple[list[dict], dict[str, list[dict]]]:
        """`held`: was bisher dasteht. Fehlt davon gerade ein Sender, soll er nicht für alle Geräte verschwinden."""
        ard, zdf, others, _, _ = AREAS[area]
        jobs = [*((_ard_rows, x) for x in ard), *((_zdf_rows, x) for x in zdf), *((self.others[x].rows, area) for x in others)]

        def read(job):
            try:
                return job[0](job[1])
            except Fehler:
                return None
            except Exception as e:  # Ändert ein Sender sein Format, soll der andere trotzdem erscheinen.
                print("Mediathek:", job[1], repr(e), file=sys.stderr, flush=True)
                return None

        with ThreadPoolExecutor(len(jobs)) as pool:
            found = list(pool.map(read, jobs))
        if time.time() - held.get("at", 0) < KEEP_PAGE_S:
            there = {t["ref"].split(":")[0].removesuffix("-serie") for r in held.get("rows", []) for t in r["titles"]}
            for name, work in (("ard", _ard_rows), ("zdf", _zdf_rows)):
                if name in there and all(x is None for (by, _), x in zip(jobs, found) if by is work):
                    raise Fehler(f"{name.upper()} antwortet gerade nicht.")
        if area == "nachrichten":
            found.append([{"title": "tagesschau und tagesthemen", "titles": self._news()}])
        sources = [x for x in found if x]
        rows, parts = arrange(area, sources, time.time())
        # Beim ZDF bleiben Serien stehen, von denen nur noch der Trailer da ist, bei Red Bull ganz leere.
        shows = {t["ref"] for r in rows for t in r["titles"] if t["ref"].startswith(("redbull-serie:", "servus-serie:", *(("zdf-serie:",) if area in ("serien", "sport") else ())))}
        if shows:
            with ThreadPoolExecutor(6) as pool:
                empty = {ref for ref, there in zip(shows, pool.map(self._has_episodes, shows)) if not there}
            rows = [{**r, "titles": [t for t in r["titles"] if t["ref"] not in empty]} for r in rows]
        if not rows:
            raise Fehler("Die Mediatheken antworten gerade nicht.")
        return rows, parts

    def _has_episodes(self, ref: str) -> bool:
        try:
            return bool(self.series(ref)["episodes"])
        except Fehler:
            return True

    def _news(self) -> list[dict]:
        """Die Ausgaben von tagesschau und tagesthemen stehen auf ihrer Seite ohne Datum; hier kommen sie aus der Sendung selbst."""
        def latest(crid):
            found = _try(f"{ARD}widgets/ard/asset/{_urlid(crid)}?pageNumber=0&pageSize=6&embedded=true&seasoned=false&withAudiodescription=false&withOriginalWithSubtitle=false&withOriginalversion=false&single=false")
            return [x for x in map(_from_ard, found.get("teasers") or []) if x and x["kind"] == "film"]
        with ThreadPoolExecutor(2) as pool:
            return [t for titles in pool.map(latest, ("crid://daserste.de/tagesschau", "crid://daserste.de/tagesthemen")) for t in titles]

    def page(self, area: str, cached: bool = False) -> dict:
        """Die Reihen eines Bereichs. `cached`: nur, was schon da ist."""
        if area not in AREAS:
            raise Fehler("Diesen Bereich gibt es nicht.")
        def fetch() -> dict:
            rows, parts = self._read_page(area, held)
            return {"at": int(time.time()), "rows": rows, "parts": parts}

        old, name, error = self.pages.get(area) or {}, f"seite {area}", None
        held = self.mediathek.shared.newer(name, old)
        if not cached:
            try:
                held = self.mediathek.shared.renew(name, PAGE_AGE_S, held, fetch)
            except Fehler as e:
                error = str(e)
        if held is not old:
            with self.lock:
                self.pages[area] = held
                _write(self.pages_path, self.pages)
        rows = held.get("rows", [])
        # Gemerktes von gestern kann inzwischen abgelaufen sein.
        now = time.time()
        rows = [{**r, "titles": [t for t in r["titles"] if not t["until"] or t["until"] > now]} for r in rows]
        return {"rows": [r for r in rows if r["titles"]], "stands": self.mediathek.stands(), "marked": self._marked(), **({"error": error} if error else {})}

    def start(self, cached: bool = False) -> dict:
        """Angefangenes, neue Folgen gemerkter Serien, Gemerktes und darunter das Beliebteste."""
        areas = ("filme", "serien", "dokus", "sport")
        with ThreadPoolExecutor(len(areas)) as pool:
            pages = dict(zip(areas, pool.map(lambda a: self.page(a, cached), areas)))
        stands = self.mediathek.stands()
        known = _read(self.mediathek.known_path, {})
        watching = [t for s in stands if not s["seen"] and s["id"] in known and (t := self._as_title(known[s["id"]])) and (not t["until"] or t["until"] > time.time())]
        marked = self._marked()
        seen = {s["id"] for s in stands}
        rows = [
            {"id": "weiter", "title": "Weiterschauen", "titles": watching[:ROW_MAX]},
            {"id": "neu", "title": "Neue Folgen deiner Sendungen", "titles": [] if cached else [t for t in self._fresh(marked) if t["id"] not in seen]},
            {"id": "gemerkt", "title": "Gemerkt", "titles": [*marked, *self._old_favorites()]},
        ]
        for area, pick, name in (("filme", "Gerade beliebt", "Beliebte Filme"), ("serien", "Top-Serien", "Top-Serien"), ("filme", "bald-weg", "Filme, die bald weg sind"), ("dokus", "Gerade beliebt", "Beliebte Dokus"), ("dokus", "Neu dabei", "Neue Dokus"), ("sport", "Aktuell im Fokus", "Aktueller Sport")):
            found = next((r for r in pages[area]["rows"] if r["id"] == pick), None)
            if found:
                rows.append({"id": f"{area}-{pick}", "title": name, "titles": found["titles"]})
        errors = [p["error"] for p in pages.values() if p.get("error")]
        return {"rows": [r for r in rows if r["titles"]], "stands": stands, "marked": marked, **({"error": errors[0]} if errors else {})}

    def _as_title(self, item: dict) -> dict | None:
        """Was mediathek.py sich gemerkt hat, in der Form dieser Ansicht."""
        if item.get("rubrik"):
            return item["rubrik"]
        topic = item.get("topic") or ""
        return _title(
            f"alt:{item['id']}", id=item["id"], title=item["title"], showTitle=topic, text=item["description"], sender=item["sender"], duration=item["duration"], date=item["timestamp"],
            tile=f"/kachel/{item['id']}", picture=f"/bild/{item['id']}",
        )

    def _old_favorites(self) -> list[dict]:
        """Lieblingsreihen aus der Ansicht „Von A bis Z“; `old` braucht deren Seite."""
        found = []
        for x in _read(self.mediathek.favorites_path, []):
            item = x["item"]
            found.append({**(self._as_title(item) or {}), "ref": f"alt-serie:{item['id']}", "kind": "series", "title": item["topic"] or item["title"], "showTitle": "", "duration": 0, "old": item})
        return found

    def _fresh(self, marked: list[dict]) -> list[dict]:
        """Die neueste Folge jeder gemerkten Serie, wenn sie erst vor Kurzem kam."""
        def newest(show):
            try:
                episodes = self.series(show["ref"])["episodes"]
            except Fehler:
                return None
            last = max(episodes, key=lambda e: e["date"], default=None)
            return last if last and time.time() - FRESH_S < last["date"] else None
        shows = [t for t in marked if t["kind"] == "series"][:30]
        with ThreadPoolExecutor(6) as pool:
            return sorted((x for x in pool.map(newest, shows) if x), key=lambda t: -t["date"])

    # ---------- Merken ----------

    def _marked(self) -> list[dict]:
        now = time.time()
        return [t for t in _read(self.marked_path, []) if not t["until"] or t["until"] > now]

    def mark(self, title: dict, on: bool) -> list[dict]:
        ref = str(title.get("ref") or "")
        if not self._split_ref(ref):
            raise Fehler("Das lässt sich nicht merken.")
        clean = {k: title[k] if isinstance(title.get(k), type(v)) else v for k, v in _title(ref).items()}
        with self.lock:
            rest = [t for t in self._marked() if t["ref"] != ref]
            _write(self.marked_path, [clean, *rest] if on else rest)
        return self._marked()

    @staticmethod
    def _split_ref(ref: str) -> tuple[str, str] | None:
        kind, _, item = ref.partition(":")
        return (kind, item) if kind.removesuffix("-serie") in ("ard", "zdf", *OTHERS) and ID.fullmatch(item) else None

    # ---------- Serien ----------

    def series(self, ref: str) -> dict:
        """Eine Serie mit ihren Folgen. Zählbare Staffeln laufen von vorn, Sendungen ohne Ende mit der neuesten Ausgabe zuerst."""
        held = self.seen_series.get(ref)
        if held and time.time() - held[0] < SERIES_AGE_S:
            return {**held[1], "stands": self.mediathek.stands()}
        kind, item = self._split_ref(ref) or ("", "")
        if kind == "ard-serie":
            found = self._ard_series(ref, item)
        elif kind == "zdf-serie":
            found = self._zdf_series(ref, item)
        elif kind.endswith("-serie"):
            found = self.others[kind.removesuffix("-serie")].series(ref, item)
        else:
            raise Fehler("Diese Serie gibt es nicht.")
        now = time.time()
        # Manche Sendung zeigt auf ihrer eigenen Seite nur die neueste Ausgabe, auf der des Bereichs aber mehr.
        more = [e for page in list(self.pages.values()) for e in (page.get("parts") or {}).get(ref, [])]
        episodes = _once([e for e in [*found["episodes"], *more] if not e["until"] or e["until"] > now], found["title"]["title"])
        # Jahreszahlen sind keine Staffeln, die man von vorn schaut.
        counted = [e for e in episodes if 0 < e["season"] < 1900 and e["episode"]]
        story = not found["endless"] and len(counted) * 2 > len(episodes)
        if not story and not found["endless"] and episodes and all(e["episode"] and not e["season"] for e in episodes):
            story, episodes = True, [{**e, "season": 1} for e in episodes]
        if story:
            # Ohne Nummer sind es Extras; sie stehen am Ende.
            episodes = sorted(episodes, key=lambda e: (e["season"] or 9999, e["episode"] or 9999, e["date"]))
        else:
            episodes = sorted(episodes, key=lambda e: -e["date"])[:EPISODES_MAX]
        for e in episodes:
            e["show"], e["showTitle"] = ref, found["title"]["title"]
        result = {"title": {**found["title"], "until": 0}, "story": story, "episodes": episodes}
        if episodes:
            self.seen_series[ref] = (time.time(), result)
            while len(self.seen_series) > 60:
                del self.seen_series[next(iter(self.seen_series))]
        return {**result, "stands": self.mediathek.stands()}

    def _ard_series(self, ref: str, item: str) -> dict:
        quoted = urllib.parse.quote(item, safe="")
        page = _get(f"{ARD}pages/ard/grouping/{quoted}?embedded=true")
        widget = next((w for w in page.get("widgets") or [] if w.get("compilationType") == "itemsOfShow" or w.get("teasers")), {})
        teasers, paging = list(widget.get("teasers") or []), widget.get("pagination") or {}
        size, total = paging.get("pageSize") or 48, min(paging.get("totalElements") or 0, 2 * EPISODES_MAX)
        # Je Folge zählen auch Hörfassungen mit; darum reicht eine Seite oft nicht.
        more = range(1, -(-total // size)) if len(teasers) < total else ()
        address = ((widget.get("links") or {}).get("self") or {}).get("href") or ""
        if more and address.startswith(ARD):
            with ThreadPoolExecutor(4) as pool:
                for found in pool.map(lambda n: _try(re.sub(r"pageNumber=\d+", f"pageNumber={n}", address)), more):
                    teasers += found.get("teasers") or []
        images = page.get("images") or {}
        hero = page.get("heroImage") or {}
        title, line = _split(_plain(page.get("title")))
        about = _title(
            ref, kind="series", title=title, line=line, text=_story(page.get("synopsis")), sender=(page.get("publicationService") or {}).get("name") or "ARD",
            poster=_ard_picture(images, ("aspect3x4", "3x4"), POSTER), tile=_ard_picture(images, ("aspect16x9", "16x9"), TILE),
            picture=str(hero.get("src") or "").replace("{width}", str(WIDE)) or _ard_picture(images, ("aspect16x9", "16x9"), WIDE),
        )
        episodes = [x for x in map(_from_ard, teasers) if x and x["kind"] == "film"]
        about["sender"] = about["sender"] if page.get("publicationService") or not episodes else episodes[0]["sender"]
        endless = (page.get("coreAssetType") or next(((t.get("show") or {}).get("coreAssetType") for t in teasers if t.get("show")), "")) == "INFINITE_SERIES"
        return {"title": about, "episodes": episodes, "endless": endless}

    def _zdf_series(self, ref: str, item: str) -> dict:
        page = _get(ZDF + urllib.parse.quote(item, safe=""))
        raw = page.get("document") or {}
        about = _from_zdf({**raw, "id": item, "contentType": "brand"}) or _title(ref, title="Serie", kind="series", sender="ZDF")
        header = page.get("stageHeader") or {}
        if not about["picture"]:
            about.update({k: v for k, v in (_from_zdf({**header, "id": item, "titel": about["title"], "contentType": "brand"}) or {}).items() if k in ("picture", "tile", "poster")})
        teasers = [t for c in page.get("cluster") or [] for t in c.get("teaser") or [] if t.get("brandId") in (item, None)]
        return {"title": {**about, "ref": ref, "id": _key(ref)}, "episodes": [x for x in map(_from_zdf, teasers) if x and x["kind"] == "film"], "endless": False}

    # ---------- Einzelnes ----------

    def about(self, ref: str) -> dict:
        """Beschreibung und was der Sender gerade nicht zeigt; die Listen der ARD enthalten beides nicht."""
        kind, item = self._split_ref(ref) or ("", "")
        quoted = urllib.parse.quote(item, safe="")
        if kind == "ard":
            raw = self._ard_item(quoted)
            return {"text": _story(raw.get("synopsis")), "blocked": self._ard_blocked(raw)}
        if kind == "ard-serie":
            return {"text": _story(_get(f"{ARD}pages/ard/grouping/{quoted}?embedded=true").get("synopsis")), "blocked": ""}
        if kind in ("zdf", "zdf-serie"):
            raw = _get(ZDF + quoted).get("document") or {}
            return {"text": _plain(raw.get("textLong") or raw.get("beschreibung")), "blocked": "" if kind == "zdf-serie" else self._zdf_blocked(raw)}
        return {"text": "", "blocked": self.others[kind].blocked(item) if kind in OTHERS else ""}

    @staticmethod
    def _ard_item(quoted: str) -> dict:
        return next(iter(_get(f"{ARD}pages/ard/item/{quoted}?embedded=true&mcV6=true").get("widgets") or []), {})

    @staticmethod
    def _ard_blocked(raw: dict) -> str:
        if raw.get("blockedByFsk"):
            age = _age(raw.get("maturityContentRating"))
            return f"Ab {age or 16}: Die ARD zeigt das erst ab {23 if age >= 18 else 22} Uhr."
        return "" if raw.get("mediaCollection") else "Die ARD gibt dieses Video gerade nicht frei."

    @staticmethod
    def _zdf_blocked(raw: dict) -> str:
        if any(x.get("url") for x in raw.get("formitaeten") or []):
            return ""
        age = _age(raw.get("fsk"))
        return f"Ab {age}: Das ZDF zeigt das erst ab {23 if age >= 18 else 22} Uhr." if age >= 16 else "Das ZDF gibt dieses Video gerade nicht frei."

    def _stream(self, ref: str) -> tuple[str, list[dict]]:
        """Adresse des Videos und seine Untertitel."""
        kind, item = self._split_ref(ref) or ("", "")
        quoted = urllib.parse.quote(item, safe="")
        if kind == "ard":
            raw = self._ard_item(quoted)
            if blocked := self._ard_blocked(raw):
                raise Fehler(blocked)
            return ard_stream(raw)
        if kind == "zdf":
            raw = _get(ZDF + quoted).get("document") or {}
            if blocked := self._zdf_blocked(raw):
                raise Fehler(blocked)
            return zdf_stream(raw)
        if kind in OTHERS:
            return self.others[kind].stream(item)
        raise Fehler("Dieses Video gibt es nicht mehr.")

    def _job(self, title: dict, again: bool = False) -> dict:
        url, subtitles = self._stream(title["ref"])
        result = self.mediathek._result(title["id"])
        os.makedirs(self.mediathek.results, exist_ok=True)
        old = _read(result, {})
        stand = next((s for s in self.mediathek.stands() if s["id"] == title["id"] and not s["seen"]), None)
        # Für „Weiterschauen“.
        self.mediathek._remember([{
            "id": title["id"], "channel": "", "sender": title["sender"], "color": "#2b5c8f", "topic": title["showTitle"], "title": title["title"], "description": title["text"],
            "timestamp": title["date"], "duration": title["duration"], "url": "", "hd": True, "subtitle": None, "website": "", "rubrik": title,
        }])
        show = title["showTitle"]
        name = f"{show}  ·  {title['title']}" if show and _word(show) not in _word(title["title"]) else title["title"]
        job = {
            "url": url, "title": name, "result": result, "start": 0 if again or not stand else max(0, stand["position"] - 3),
            "subtitle": old.get("subtitle"), "subtitles": subtitles,
            # Bei Pluto TV steckt Werbung im Stream; der Player braucht dafür eine eigene Abspielliste.
            "pieces": title["ref"].startswith("pluto:"),
        }
        if title["show"] and title["episode"]:
            job["series"] = {"source": "rubriken", "dirs": self.dirs, "args": [title["show"], title["ref"]]}
        return job

    def launch(self, title: dict, again: bool = False) -> dict:
        ref = str(title.get("ref") or "")
        if ref.startswith("alt:"):
            return self.mediathek.launch(ref[4:], again)
        if not self._split_ref(ref):
            raise Fehler("Dieses Video gibt es nicht mehr.")
        full = {k: title[k] if isinstance(title.get(k), type(v)) else v for k, v in _title(ref).items()}
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "film.py")
        job = {"argv": ["/usr/bin/python3", script, json.dumps(self._job(full, again))], "env": {}, "cwd": self.mediathek.home, "key": f"mediathek:{full['id']}", "played": self.mediathek.played_path}
        return {"job": job, "art": {"cover": full["tile"] or full["picture"] or None, "hero": full["picture"] or None}}

    # Für film.py: welche Folge danach kommt.
    def around(self, show: str, ref: str) -> dict | None:
        found = self.series(show)
        episodes = found["episodes"]
        at = next((i for i, e in enumerate(episodes) if e["ref"] == ref), -1)
        after = episodes[at + 1] if found["story"] and 0 <= at < len(episodes) - 1 else None
        if not after or not after["episode"]:
            return None
        return {"imdb": None, "season": 0, "episode": 0, "segments": {}, "next": {"name": after["title"], "args": [show, after["ref"]]}}

    def next_job(self, show: str, ref: str, _name: str) -> dict:
        title = next((e for e in self.series(show)["episodes"] if e["ref"] == ref), None)
        if not title:
            raise Fehler("Diese Folge gibt es nicht mehr.")
        return self._job(title)

    # ---------- Suche ----------

    def search(self, text: str) -> dict:
        term = (text or "").strip()
        if len(term) < 2:
            return {"rows": []}
        quoted = urllib.parse.quote(term)

        def ard(what):
            return [x for x in map(_from_ard, _try(f"{ARD}widgets/ard/search/{what}?searchString={quoted}&pageNumber=0&pageSize=30&embedded=true").get("teasers") or []) if x]

        def others():
            try:
                found = self.mediathek.search(term)["items"]
            except Fehler:
                return []
            return [self._as_title(x) for x in found if not NO_TITLE.search(x["title"])]

        def other(source):
            try:
                return source.search(term)
            except Exception as e:  # Fällt eine Quelle aus, sollen die anderen trotzdem antworten.
                print("Mediathek:", source.name, repr(e), file=sys.stderr, flush=True)
                return []

        with ThreadPoolExecutor(7) as pool:
            more = [pool.submit(other, s) for s in self.others.values()]
            shows, videos, rest, brands = pool.submit(ard, "grouping"), pool.submit(ard, "vod"), pool.submit(others), pool.submit(self._zdf_shows)
            words = term.lower().split()
            zdf = [t for t in brands.result() if all(w in f"{t['title']} {t['text']}".lower() for w in words)]
            zdf.sort(key=lambda t: term.lower() not in t["title"].lower())
            extra = [x.result() for x in more]
            kinds = lambda fits: [[t for t in titles if fits(t)] for titles in extra]
            rows = [
                {"id": "sendungen", "title": "Sendungen und Serien", "titles": _once(_mixed([shows.result(), zdf[:20], *kinds(lambda t: t["kind"] == "series")]))},
                {"id": "filme", "title": "Filme und lange Videos", "titles": _once(_mixed([[t for t in videos.result() if t["duration"] >= 40 * 60], *kinds(lambda t: t["kind"] == "film" and t["duration"] >= 40 * 60)]))},
                {"id": "folgen", "title": "Folgen und Beiträge", "titles": _once(_mixed([[t for t in videos.result() if t["duration"] < 40 * 60], rest.result(), *kinds(lambda t: t["kind"] == "film" and t["duration"] < 40 * 60)]))},
            ]
        return {"rows": [r for r in rows if r["titles"]], "stands": self.mediathek.stands()}

    def _zdf_shows(self) -> list[dict]:
        """Eine Suche hat die Schnittstelle des ZDF nicht, aber ein Verzeichnis aller Sendungen."""
        held = self.pages.get("zdf-a-z") or {}
        if time.time() - held.get("at", 0) < 24 * 3600:
            return held["titles"]
        try:
            titles = _once([t for r in _zdf_rows("sendungen-100") for t in r["titles"]])
        except Fehler:
            return held.get("titles", [])
        with self.lock:
            self.pages["zdf-a-z"] = {"at": int(time.time()), "titles": titles}
            _write(self.pages_path, self.pages)
        return titles


def ard_stream(raw: dict) -> tuple[str, list[dict]]:
    """Die schärfste deutsche Fassung ohne Bildbeschreibung; eine Datei lässt sich schneller spulen als ein Stream."""
    embedded = (raw.get("mediaCollection") or {}).get("embedded") or {}
    best, found = (-1, -1, -1, -1), ""
    for stream in embedded.get("streams") or []:
        for media in stream.get("media") or []:
            url = str(media.get("url") or "")
            url = f"https:{url}" if url.startswith("//") else url
            audios = media.get("audios") or [{}]
            if not url.startswith("https://") or "dash" in (media.get("mimeType") or ""):
                continue
            plain = all(a.get("kind") in (None, "standard") for a in audios)
            german = any(str(a.get("languageCode") or "deu").startswith(("de", "ger")) for a in audios)
            score = (int(plain), int(german), min(media.get("maxVResolutionPx") or 0, 1080), int(media.get("mimeType") == "video/mp4"))
            if score > best:
                best, found = score, url
    if not found:
        raise Fehler("Zu diesem Video gibt es gerade keinen Stream.")
    subtitles = []
    for track in embedded.get("subtitles") or []:
        source = next((s["url"] for s in track.get("sources") or [] if s.get("kind") == "webvtt" and str(s.get("url", "")).startswith("https://")), None)
        if source:
            subtitles.append({"language": "de" if str(track.get("languageCode") or "de").startswith("de") else track["languageCode"], "url": source, "forced": False})
    return found, subtitles


def zdf_stream(raw: dict) -> tuple[str, list[dict]]:
    found = [x for x in raw.get("formitaeten") or [] if str(x.get("url", "")).startswith("https://")]
    rank = lambda x: (x.get("class") == "main", str(x.get("language") or "deu") == "deu", bool(x.get("hd")), x.get("quality") == "auto")
    subtitles = [
        {"language": "de" if c.get("language") == "deu" else c.get("language") or "de", "url": c["uri"], "forced": False}
        for c in raw.get("captions") or [] if c.get("format") == "webvtt" and str(c.get("uri", "")).startswith("https://")
    ]
    return max(found, key=rank)["url"], subtitles[:3]
