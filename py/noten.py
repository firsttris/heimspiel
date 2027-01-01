"""IMDb-Noten für Spielfilme im Fernsehprogramm. Lieber keine Note als die eines anderen Films."""
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from ablage import read, write

SEARCH = "https://v3.sg.media-imdb.com/suggestion/x/{}.json"
META = "https://v3-cinemeta.strem.io/meta/movie/{}.json"
TIMEOUT_S = 12
MAX_BYTES = 3_000_000
WORKERS = 4
# So viele Filme je Durchgang; der Rest folgt beim nächsten.
MOST = 300
KEEP_S = 30 * 86400
TRIES = 3
IMDB = re.compile(r"tt\d{5,12}")


def _json(url: str) -> dict:
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(request, timeout=TIMEOUT_S) as answer:
        found = json.loads(answer.read(MAX_BYTES))
    return found if isinstance(found, dict) else {}


def _plain(words: str) -> str:
    flat = unicodedata.normalize("NFKD", words.lower().replace("ß", "ss"))
    return " ".join(re.findall(r"[a-z0-9]+", "".join(c for c in flat if not unicodedata.combining(c))))


def _same_person(mine: list[str], theirs: list[str]) -> bool:
    last = lambda names: {_plain(n).split()[-1] for n in names if _plain(n)}
    return bool(last(mine) & last(theirs))


def _key(show: dict) -> str:
    return f"{_plain(show['title'])}|{show['year']}|{_plain(' '.join(show.get('director') or []))}"


def look_up(title: str, year: int, directors: list[str]) -> float | None:
    """Sucht den Film unter seinem deutschen Titel. Jahr und Regie müssen passen; ohne Regie der Titel aufs Wort."""
    hits = _json(SEARCH.format(urllib.parse.quote(title.lower()[:90], safe=""))).get("d") or []
    films = [h for h in hits if isinstance(h, dict) and h.get("qid") in ("movie", "tvMovie") and IMDB.fullmatch(str(h.get("id"))) and isinstance(h.get("y"), int)]
    close = sorted((h for h in films if abs(h["y"] - year) <= 1), key=lambda h: abs(h["y"] - year))
    if not directors:
        close = [h for h in close if _plain(str(h.get("l"))) == _plain(title)]
    for hit in close[:TRIES]:
        meta = _json(META.format(hit["id"])).get("meta") or {}
        director = meta.get("director") or []
        if directors and not _same_person(directors, [str(d) for d in director] if isinstance(director, list) else [str(director)]):
            continue
        try:
            rating = float(meta.get("imdbRating") or 0)
        except (TypeError, ValueError):
            rating = 0
        return rating if 0 < rating <= 10 else None
    return None


class Noten:
    def __init__(self, path: str):
        self.path = path
        self._known: tuple[float, dict] = (0, {})

    def _read(self) -> dict:
        try:
            changed = os.stat(self.path).st_mtime
        except OSError:
            return {}
        if changed != self._known[0]:
            self._known = (changed, read(self.path, {}))
        return self._known[1]

    def of(self, show: dict) -> float | None:
        if not show.get("year"):
            return None
        return (self._read().get(_key(show)) or {}).get("rating")

    def learn(self, shows: list[dict]):
        """Schlägt nach, was noch fehlt. Dauert beim ersten Mal etwa eine Minute, darum nur im Hintergrund."""
        now = time.time()
        known = {k: v for k, v in self._read().items() if now - v["at"] < KEEP_S}
        todo = list({_key(s): s for s in shows if s.get("year") and _key(s) not in known}.items())[:MOST]
        if not todo:
            return

        def fetch(job: tuple[str, dict]):
            key, show = job
            try:
                return key, {"rating": look_up(show["title"], show["year"], show.get("director") or []), "at": int(now)}
            except Exception as e:  # Netz weg oder Antwort unbrauchbar: nächstes Mal wieder.
                print("tv note:", type(e).__name__, file=sys.stderr, flush=True)
                return key, None

        with ThreadPoolExecutor(WORKERS) as pool:
            known.update({k: v for k, v in pool.map(fetch, todo) if v})
        write(self.path, known)
