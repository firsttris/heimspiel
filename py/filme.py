"""Filme und Serien aus Namarr: Titelliste, Einzelheiten und der Startbefehl für film.py."""
import json
import os
import sys
import urllib.error
import urllib.request

from konsolen import Fehler

TIMEOUT_S = 20
# Ab hier läuft meist der Abspann: gilt als gesehen und beginnt wieder von vorn.
SEEN = 0.93
# Wer nur kurz hineingeschaut hat, fängt lieber von vorn an.
LOOKED_S = 60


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


class Filme:
    def __init__(self, home: str, runtime: str, settings: str):
        self.home = home
        self.config = os.path.join(settings, "namarr.json")
        self.cache = os.path.join(runtime, "filme.json")
        self.played = os.path.join(runtime, "filme-gesehen.json")
        self.results = os.path.join(runtime, "filme")

    def _ask(self, path: str, etag: str | None = None, post: bool = False) -> tuple[dict | None, str | None]:
        """Antwort und ETag; ohne Antwort hat sich seit `etag` nichts geändert."""
        config = _read(self.config, {})
        if not config.get("url"):
            raise Fehler("Namarr ist noch nicht eingerichtet.")
        headers = {"Authorization": f"Bearer {config.get('token', '')}", **({"If-None-Match": etag} if etag else {})}
        request = urllib.request.Request(config["url"] + path, headers=headers, method="POST" if post else "GET")
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT_S) as r:
                return json.load(r), r.headers.get("ETag")
        except urllib.error.HTTPError as e:
            if e.code == 304:
                return None, etag
            print(path, e, file=sys.stderr, flush=True)
            raise Fehler({
                401: "Namarr nimmt den Schlüssel nicht an.",
                403: "Namarr nimmt den Schlüssel nicht an.",
                404: "Das gibt es in Namarr nicht mehr.",
            }.get(e.code, f"Namarr meldet einen Fehler ({e.code}).")) from e
        except (OSError, ValueError) as e:
            print(path, e, file=sys.stderr, flush=True)
            raise Fehler("Namarr antwortet nicht. Ist der Server an?") from e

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
        answer = {"set": bool(_read(self.config, {}).get("url")), "stands": self.stands()}
        if cached or not answer["set"]:
            return {**answer, "titles": known.get("titles", []) if answer["set"] else []}
        try:
            fresh, etag = self._ask("/api/library/titles", known.get("etag"))
        except Fehler as e:
            return {**answer, "titles": known.get("titles", []), "error": str(e)}
        if fresh is not None:
            known = {"etag": etag, "titles": fresh["titles"]}
            _write(self.cache, known)
        return {**answer, "titles": known["titles"]}

    def details(self, title: int) -> dict:
        return self._ask(f"/api/library/titles/{int(title)}")[0]

    def _result(self, title: int, file: int) -> str:
        return os.path.join(self.results, f"{int(title)}-{int(file)}.json")

    def stands(self) -> list:
        """Wo jeder angefangene oder gesehene Film steht, zuletzt gesehene zuerst."""
        out = []
        for entry in os.scandir(self.results) if os.path.isdir(self.results) else []:
            stem, ext = os.path.splitext(entry.name)
            title, _, file = stem.partition("-")
            stand = _read(entry.path, {}) if ext == ".json" and title.isdigit() and file.isdigit() else {}
            if not stand.get("duration") or stand["position"] < LOOKED_S:
                continue
            out.append({
                "title": int(title), "file": int(file), "last": int(entry.stat().st_mtime),
                "position": stand["position"], "duration": stand["duration"], "seen": stand["position"] >= stand["duration"] * SEEN,
            })
        return sorted(out, key=lambda s: -s["last"])

    def launch(self, title: int, file: int, name: str, again: bool) -> dict:
        """Startbefehl und Bilder; `again`: von vorn statt an der gemerkten Stelle."""
        link, _ = self._ask(f"/api/library/files/{int(file)}/play", post=True)
        base = _read(self.config, {})["url"]
        full = lambda url: base + url if url.startswith("/") else url
        result = self._result(title, file)
        os.makedirs(self.results, exist_ok=True)
        old = _read(result, {})
        resume = next((s for s in self.stands() if s["file"] == file and not s["seen"]), None)
        job = {
            "url": full(link["url"]), "title": name, "result": result,
            "start": 0 if again or not resume else max(0, resume["position"] - 3),
            "subtitle": old.get("subtitle"),
            "subtitles": [{"language": s["language"], "url": full(s["url"]), "forced": ".forced." in s["url"].lower()} for s in link.get("subtitles", [])],
        }
        known = next((t for t in _read(self.cache, {}).get("titles", []) if t["id"] == title), {})
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "film.py")
        return {
            "job": {"argv": ["/usr/bin/python3", script, json.dumps(job)], "env": {}, "cwd": self.home, "key": f"{int(title)}", "played": self.played},
            "art": {"cover": known.get("poster"), "hero": known.get("backdrop") or known.get("poster")},
        }
