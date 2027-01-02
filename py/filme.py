"""Filme und Serien aus Namarr: Titelliste, Einzelheiten, wie weit was gesehen ist, und der Startbefehl für film.py."""
import http.client
import json
import os
import re
import sys
import threading
from datetime import datetime, timezone

from ablage import read as _read, write as _write
from folgen import following, play_name
from konsolen import Fehler
from namarr import NamarrFehler, ask, fetch, full, read_config

# Wer nur kurz hineingeschaut hat, fängt lieber von vorn an.
LOOKED_S = 60
# Bei wenigen MB je Stück rund ein halbes GB.
MAX_THEMES = 150
TRAILER = re.compile(r"https://www\.youtube\.com/watch\?v=[\w-]+")
IMDB = re.compile(r"tt\d{5,10}")


class Filme:
    def __init__(self, home: str, runtime: str, settings: str):
        self.home = home
        self.dirs = [home, runtime, settings]
        self.config = os.path.join(settings, "namarr.json")
        self.cache = os.path.join(runtime, "filme.json")
        self.progress = os.path.join(runtime, "filme-stand.json")
        self.played = os.path.join(runtime, "filme-gesehen.json")
        self.results = os.path.join(runtime, "filme")
        self.themes = os.path.join(runtime, "filme-musik")
        self.tags = os.path.join(runtime, "filme-musik.json")
        self.lookups = os.path.join(runtime, "filme-nachgeschlagen")
        self.syncing = threading.Lock()

    def _ask(self, path: str, *args, **more) -> tuple[dict | None, str | None]:
        return ask(read_config(self.config), path, *args, **more)

    def _known(self, path: str, cache: str) -> dict:
        """Die Antwort auf `path`, neu geladen nur, wenn sich etwas geändert hat."""
        known = _read(cache, {})
        fresh, etag = self._ask(path, etag=known.get("etag"))
        if fresh is not None:
            known = {**fresh, "etag": etag}
            _write(cache, known)
        return known

    def setup(self, url: str | None = None, token: str | None = None) -> dict:
        """Merkt sich Adresse und Schlüssel, wenn angegeben. Der Schlüssel wird nie zurückgegeben."""
        config = _read(self.config, {})
        if url is not None:
            url = url.strip().rstrip("/")
            config = {"url": url if "://" in url or not url else f"http://{url}", "token": (token or "").strip() or config.get("token", "")}
            _write(self.config, config, 0o600)
        return {"url": config.get("url", ""), "token": bool(config.get("token"))}

    def titles(self, cached: bool) -> dict:
        known = _read(self.cache, {})
        answer = {"set": bool(_read(self.config, {}).get("url")), "stands": _read(self.progress, {}).get("items", [])}
        if cached or not answer["set"]:
            return {**answer, "titles": known.get("titles", []) if answer["set"] else []}
        try:
            return {**answer, "titles": self._known("/api/library/titles", self.cache)["titles"], "stands": self.stands()}
        except NamarrFehler as e:
            return {**answer, "titles": _read(self.cache, {}).get("titles", []), "error": str(e)}

    def details(self, title: int) -> dict:
        return self._ask(f"/api/library/titles/{int(title)}")[0]

    def lookup(self, kind: str, imdb: str, cached: bool = False) -> dict | None:
        """Was Namarr über einen fremden Titel weiß; nichts ohne Namarr oder bei älteren Fassungen."""
        if kind not in ("movie", "series") or not IMDB.fullmatch(str(imdb)) or not _read(self.config, {}).get("url"):
            return None
        path = os.path.join(self.lookups, f"{kind}-{imdb}.json")
        if not cached:
            try:
                self._known(f"/api/library/lookup/{kind}/{imdb}", path)
            except NamarrFehler as e:
                if e.code == 404 and e.reason == "not-found" and os.path.exists(path):
                    os.remove(path)
            except (TypeError, ValueError) as e:
                print("Nachschlagen", imdb, type(e).__name__, file=sys.stderr, flush=True)
        found = _read(path, None)
        return found if isinstance(found, dict) else None

    def owned(self, found: list[dict]) -> list[dict]:
        """Ergänzt Treffer um die Nummer in Namarr, soweit schon einmal nachgeschlagen."""
        for t in found:
            known = _read(os.path.join(self.lookups, f"{t['kind']}-{t['id']}.json"), None) if IMDB.fullmatch(t["id"]) else None
            if isinstance(known, dict) and isinstance(known.get("titleId"), int):
                t["titleId"] = known["titleId"]
        return found

    def _result(self, title: int, file: int) -> str:
        return os.path.join(self.results, f"{int(title)}-{int(file)}.json")

    def _deliver(self):
        """Meldet Namarr, was der Player beim Beenden aufgeschrieben hat; was nicht ankommt, wartet auf das nächste Mal."""
        for entry in list(os.scandir(self.results)) if os.path.isdir(self.results) else []:
            stem, ext = os.path.splitext(entry.name)
            file = stem.partition("-")[2]
            stand = _read(entry.path, {}) if ext == ".json" and file.isdigit() else {}
            if not stand.get("duration") or stand.get("sent"):
                continue
            seen = entry.stat()
            if stand["position"] >= LOOKED_S:
                at = datetime.fromtimestamp(seen.st_mtime, timezone.utc).isoformat(timespec="seconds")
                try:
                    self._ask(f"/api/library/files/{file}/progress", {"position": min(stand["position"], stand["duration"]), "duration": stand["duration"], "at": at}, "PUT")
                except NamarrFehler as e:
                    if e.code not in (400, 404, 422):
                        raise
                    # Datei weg oder ein Trailer: Das nimmt Namarr auch später nicht.
                    print("nicht gemerkt", file, e.reason, file=sys.stderr, flush=True)
            _write(entry.path, {**stand, "sent": True})

    def stands(self) -> list:
        """Wie weit was gesehen ist, auf allen Geräten, zuletzt gesehenes zuerst."""
        with self.syncing:
            self._deliver()
            return self._known("/api/library/progress", self.progress)["items"]

    def mark(self, file: int, watched: bool) -> list:
        with self.syncing:
            self._ask(f"/api/library/files/{int(file)}/progress", {"watched": bool(watched)}, "PUT")
        return self.stands()

    def music(self, title: str) -> str | None:
        """Titelmusik auf diesem Gerät; ohne Server die vom letzten Mal. `title`: Nummer in Namarr oder „movie-tt…“."""
        os.makedirs(self.themes, exist_ok=True)
        kind, _, imdb = str(title).partition("-")
        source = f"lookup/{kind}/{imdb}" if imdb else f"titles/{int(title)}"
        path = os.path.join(self.themes, f"{title}.mp3")
        there = os.path.exists(path)
        tags = _read(self.tags, {})
        try:
            tag = fetch(read_config(self.config), f"/api/library/{source}/theme", path, there, tags.get(str(title)))
            _write(self.tags, {**_read(self.tags, {}), str(title): tag})
        except (OSError, KeyError, http.client.HTTPException) as e:
            print("Musik", title, e, file=sys.stderr, flush=True)
            return path if there else None
        os.utime(path)
        for old in sorted((e.path for e in os.scandir(self.themes)), key=os.path.getmtime)[:-MAX_THEMES]:
            os.remove(old)
        return path

    def job(self, title: int, file: int, name: str, start: float) -> dict:
        """Auftrag für film.py; `start`: ab dieser Sekunde."""
        link, _ = self._ask(f"/api/library/files/{int(file)}/play", method="POST")
        config = read_config(self.config)
        result = self._result(title, file)
        os.makedirs(self.results, exist_ok=True)
        return {
            "url": full(config, link["url"]), "title": name, "result": result, "start": max(0, start - 3),
            "file": int(file), "namarr": self.config,
            "subtitle": _read(result, {}).get("subtitle"),
            "subtitles": [{"language": s["language"], "url": full(config, s["url"]), "forced": ".forced." in s["url"].lower()} for s in link.get("subtitles", [])],
            "series": {"source": "filme", "dirs": self.dirs, "args": [int(title), int(file)]},
        }

    def around(self, title: int, file: int) -> dict | None:
        """Welche Folge das ist und welche danach kommt; nichts bei Filmen."""
        found = self.details(title)
        episodes = [e for s in found.get("seasons") or [] for e in s["episodes"]]
        # Eine Datei kann mehrere Folgen enthalten: Weiter geht es nach der letzten.
        mine = [i for i, e in enumerate(episodes) if any(f["id"] == file for f in e["files"])]
        if not mine:
            return None
        first = episodes[mine[0]]
        after = following(episodes, mine[-1], datetime.now().strftime("%Y-%m-%d"))
        files = after["files"] if after else []
        return {
            "imdb": found.get("imdbId"), "season": first["season"], "episode": first["episode"],
            "segments": next(f for f in first["files"] if f["id"] == file).get("segments"),
            "next": {"name": play_name(found["title"], after["season"], after["episode"], after["title"]), "args": [int(title), files[0]["id"]]} if files else None,
        }

    def next_job(self, title: int, file: int, name: str) -> dict:
        stand = next((s for s in _read(self.progress, {}).get("items", []) if s["fileId"] == file and not s["watched"]), {})
        return self.job(title, file, name, stand.get("position") or 0)

    def launch(self, title: int, file: int, name: str, start: float) -> dict:
        """Startbefehl und Bilder."""
        return self._start(title, self.job(title, file, name, start), f"{int(title)}")

    def trailer(self, title: int, name: str, url: str) -> dict:
        """Trailer liegen auf YouTube; mpv bringt mit, was es dafür braucht."""
        if not TRAILER.fullmatch(url):
            raise Fehler("Diesen Trailer kann Heimspiel nicht abspielen.")
        # Mehr als der Bildschirm zeigt, lädt nur länger.
        job = {"url": url, "title": name, "start": 0, "options": ["--ytdl-format=bv*[height<=1440]+ba/b"]}
        return self._start(title, job, f"trailer-{int(title)}")

    def _start(self, title: int, job: dict, key: str) -> dict:
        known = next((t for t in _read(self.cache, {}).get("titles", []) if t["id"] == title), {})
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "film.py")
        return {
            "job": {"argv": ["/usr/bin/python3", script, json.dumps(job)], "env": {}, "cwd": self.home, "key": key, "played": self.played},
            "art": {"cover": known.get("poster"), "hero": known.get("backdrop") or known.get("poster")},
        }
