"""Was eine laufende Folge umgibt: Vorspann, Rückblick und Abspann, und welche Folge danach kommt.

Kapitel der Datei gelten zuerst, dann die Zeiten von Namarr. Fehlen sie, helfen zwei offene Datenbanken, die nur die IMDb-Nummer und die Folge erfahren.
"""
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

INTRODB = "https://api.introdb.app/segments"
THEINTRODB = "https://api.theintrodb.org/v2/media"
ARM = "https://arm.haglund.dev/api/v2/imdb"
ANISKIP = "https://api.aniskip.com/v2/skip-times"
TIMEOUT_S = 8
IMDB = re.compile(r"tt\d{5,10}")
NUMBER = r"^\s*(?:\d+\s*[.:-]\s*)?"
OPENING = re.compile(NUMBER + r"(?:opening|intro|op|vorspann|title sequence|opening credits|main titles?)\b", re.I)
RECAP = re.compile(NUMBER + r"(?:recap|previously|rückblick|was bisher)", re.I)
CREDITS = re.compile(NUMBER + r"(?:ending|ed|outro|(?:end |closing )?credits|abspann)\b", re.I)
SKIP_MIN_S, SKIP_MAX_S = 5, 300
# So nah am Ende der Datei gilt ein Abschnitt als letzter.
END_S = 8
# Ist unsere Fassung um so viel kürzer als die der Datenbank, beginnt der Abspann höchstens früher: Verpasst wird nichts.
SHORTER_S = 20


def play_name(title: str, season: int, episode: int, name: str | None) -> str:
    """Wie `playName` in filme.ts."""
    return f"{title}  ·  {f'S{season} F{episode}' if season else 'Extra'}{f'  {name}' if name else ''}"


def following(episodes: list[dict], at: int, today: str) -> dict | None:
    """Die Folge danach. Nach Extras kommt nichts, und nichts, was noch nicht lief."""
    after = episodes[at + 1] if 0 <= at < len(episodes) - 1 else None
    if not after or not episodes[at]["season"] or not after["season"] or (after.get("airDate") or "") > today:
        return None
    return after


def _ask(url: str, default=None):
    default = {} if default is None else default
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Heimspiel"}), timeout=TIMEOUT_S) as r:
            found = json.loads(r.read(200_000))
            return found if isinstance(found, type(default)) else default
    except urllib.error.HTTPError as e:
        if e.code != 404:
            print("Vorspann:", e, file=sys.stderr, flush=True)
    except (OSError, ValueError) as e:
        print("Vorspann:", type(e).__name__, file=sys.stderr, flush=True)
    return default


def _span(raw) -> tuple[float, float | None] | None:
    """Anfang und Ende in Sekunden; ohne Ende geht es bis zum Schluss."""
    raw = raw[0] if isinstance(raw, list) and raw else raw
    if not isinstance(raw, dict):
        return None
    start, end = raw.get("start_ms") or 0, raw.get("end_ms")
    if not isinstance(start, (int, float)) or not isinstance(end, (int, float, type(None))):
        return None
    return start / 1000, end / 1000 if end else None


def _aniskip(imdb: str, season: int, episode: int) -> dict:
    """Fragt AniSkip für Anime-Openings, -Recaps und -Endings ab (IMDb → MAL-ID über ARM)."""
    rows = _ask(f"{ARM}?{urllib.parse.urlencode({'id': imdb, 'include': 'myanimelist'})}", [])
    mal_ids = [r["myanimelist"] for r in rows if isinstance(r, dict) and isinstance(r.get("myanimelist"), int)]
    if not mal_ids or (season > 1 and len(mal_ids) > 1):
        # Bei geteilten Staffeln nennt ARM keine Staffelnummer: ab Staffel 2 nur nutzen, wenn es eine eindeutige MAL-ID gibt.
        return {}
    query = urllib.parse.urlencode([("types", t) for t in ("op", "mixed-op", "recap", "ed", "mixed-ed")] + [("episodeLength", "0")])
    data = _ask(f"{ANISKIP}/{mal_ids[0]}/{episode}?{query}", {})
    if not data.get("found"):
        return {}
    by_type: dict[str, tuple[float, float]] = {}
    for item in data.get("results") or []:
        iv = item.get("interval") or {}
        start, end = iv.get("startTime"), iv.get("endTime")
        if isinstance(start, (int, float)) and isinstance(end, (int, float)) and end > start:
            by_type.setdefault(item.get("skipType", ""), (float(start), float(end)))
    return {
        "intro": by_type.get("op") or by_type.get("mixed-op"),
        "recap": by_type.get("recap"),
        "credits": by_type.get("ed") or by_type.get("mixed-ed"),
    }


def look_up(imdb: str | None, season: int, episode: int) -> dict:
    """{"intro", "recap", "credits": (von, bis)}, "more": nach dem Abspann kommt noch etwas."""
    if not IMDB.fullmatch(str(imdb or "")) or not season or not episode:
        return {}
    query = urllib.parse.urlencode({"imdb_id": imdb, "season": season, "episode": episode})
    with ThreadPoolExecutor(max_workers=2) as pool:
        first, second = pool.map(_ask, (f"{INTRODB}?{query}", f"{THEINTRODB}?{query}"))
    out = {
        "intro": _span(first.get("intro")) or _span(second.get("intro")),
        "recap": _span(first.get("recap")) or _span(second.get("recap")),
        "credits": _span(first.get("outro")) or _span(second.get("credits")),
        "more": bool(first.get("post_credits")),
    }
    if not out["intro"] or not out["credits"]:
        ani = _aniskip(str(imdb), season, episode)
        for key in ("intro", "recap", "credits"):
            out[key] = out[key] or ani.get(key)
    return out


def from_namarr(segments: dict | None) -> dict:
    """Wie `look_up`, aus dem, was Namarr über die Datei weiß; ältere Fassungen nennen nichts."""
    found = {}
    for key in ("intro", "recap", "credits"):
        span = (segments or {}).get(key)
        found[key] = (span["start"], span["end"]) if span else None
    return {**found, "more": bool((segments or {}).get("afterCredits"))}


def times(imdb: str | None, season: int, episode: int, segments: dict | None) -> dict:
    """Was Namarr weiß, gilt; nur wenn Vorspann oder Abspann fehlt, werden die Datenbanken gefragt."""
    own = from_namarr(segments)
    if own["intro"] and own["credits"]:
        return own
    other = look_up(imdb, season, episode)
    # Ob nach dem Abspann noch etwas kommt, zählt von beiden: Lieber einmal zu lange warten.
    return {**{key: own[key] or other.get(key) for key in ("intro", "recap", "credits")}, "more": own["more"] or other.get("more", False)}


def sections(chapters: list[dict], known: dict, duration: float) -> dict:
    """{"skips": [(von, bis, Worte)], "credits": Sekunde oder None, "last": nach dem Abspann ist sicher Schluss}."""
    out: dict = {"skips": [], "credits": None, "last": False}
    if not duration:
        return out
    marks = sorted(((c.get("time") or 0, c.get("title") or "") for c in chapters), key=lambda m: m[0])
    for i, (start, title) in enumerate(marks):
        end = marks[i + 1][0] if i + 1 < len(marks) else duration
        words = "Rückblick überspringen" if RECAP.match(title) else "Vorspann überspringen" if OPENING.match(title) else None
        if words and start < duration / 2 and SKIP_MIN_S <= end - start <= SKIP_MAX_S:
            out["skips"].append((start, end, words))
        elif CREDITS.match(title) and start > duration / 2:
            out["credits"], out["last"] = start, end >= duration - END_S
    for key, words in (("intro", "Vorspann überspringen"), ("recap", "Rückblick überspringen")):
        span = known.get(key)
        if span and span[1] and not any(w == words for _, _, w in out["skips"]) and span[0] < duration / 2 and SKIP_MIN_S <= span[1] - span[0] <= SKIP_MAX_S:
            out["skips"].append((*span, words))
    span = known.get("credits")
    if out["credits"] is None and span and duration / 2 < span[0] < duration - END_S:
        # Endet er dort genau mit unserer Datei, ist es dieselbe Fassung; sonst könnten die Zeiten verschoben sein.
        out["credits"], out["last"] = span[0], bool(span[1]) and -END_S <= span[1] - duration <= SHORTER_S and not known.get("more")
    return out
