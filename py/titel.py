"""Was alle Quellen der Mediathek teilen: abfragen, aufräumen und die gemeinsame Form eines Titels."""
import hashlib
import http.client
import json
import re
import sys
import urllib.request
from datetime import datetime

from konsolen import Fehler
from mediathek import _ssl_context

TIMEOUT_S = 15
ANSWER_MAX = 30_000_000
# So breit werden Bilder geholt: Bühne, Kachel, Poster.
WIDE, TILE, POSTER = 1600, 640, 480
ID = re.compile(r"[A-Za-z0-9_\-.:%=~+/]{3,300}")


def _key(ref: str) -> str:
    """Dieselbe Art Kennung wie bei MediathekViewWeb, damit Merken und Weiterschauen für alles gleich geht."""
    return hashlib.sha1(ref.encode("utf-8")).hexdigest()[:12]


def _get(url: str, headers: dict | None = None, quiet: bool = False) -> dict:
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept-Language": "de-DE,de", **(headers or {})}), timeout=TIMEOUT_S, context=_ssl_context()) as r:
            found = json.loads(r.read(ANSWER_MAX))
    except (OSError, ValueError, http.client.HTTPException) as e:
        if not quiet:
            print("Mediathek:", type(e).__name__, getattr(e, "code", ""), file=sys.stderr, flush=True)
        raise Fehler("Die Mediathek antwortet gerade nicht.") from e
    return found if isinstance(found, dict) else {}


def _try(url: str, headers: dict | None = None, quiet: bool = False) -> dict:
    try:
        return _get(url, headers, quiet)
    except Fehler:
        return {}


def _iso(text) -> int:
    try:
        return int(datetime.fromisoformat(str(text).replace("Z", "+00:00")).timestamp())
    except ValueError:
        return 0


def _age(text) -> int:
    found = re.search(r"\d+", str(text or ""))
    return int(found[0]) if found else 0


def _plain(text) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", str(text or ""))).strip()


def _title(ref: str, **rest) -> dict:
    return {
        "id": _key(ref), "ref": ref, "kind": "film", "title": "", "line": "", "text": "", "sender": "", "poster": "", "tile": "", "picture": "", "duration": 0,
        "until": 0, "date": 0, "year": 0, "fsk": 0, "season": 0, "episode": 0, "show": "", "showTitle": "", "showPoster": "", "showTile": "", "showPicture": "", **rest,
    }
