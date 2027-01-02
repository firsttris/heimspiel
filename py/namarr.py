"""Anfragen an Namarr; Adresse und Schlüssel stehen nur in der Einstellungsdatei."""
import http.client
import json
import os
import shutil
import sys
import urllib.error
import urllib.request

from konsolen import Fehler

TIMEOUT_S = 20


class NamarrFehler(Fehler):
    """`code`: HTTP-Status, 0 ohne Antwort; `reason`: Namarrs Kurzname für den Fehler."""

    def __init__(self, words: str, code: int = 0, reason: str = ""):
        super().__init__(words)
        self.code, self.reason = code, reason


def read_config(path: str) -> dict:
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def fetch(config: dict, path: str, target: str, known: bool, etag: str | None) -> str | None:
    """Lädt eine Datei nach `target` und gibt ihr ETag zurück; hat sie sich nicht geändert, bleibt sie liegen."""
    headers = {"Authorization": f"Bearer {config.get('token', '')}", **({"If-None-Match": etag} if known and etag else {})}
    try:
        with urllib.request.urlopen(urllib.request.Request(config["url"] + path, headers=headers), timeout=TIMEOUT_S) as r:
            with open(target + ".neu", "wb") as f:
                shutil.copyfileobj(r, f)
                size = r.headers.get("Content-Length")
                if size and f.tell() != int(size):
                    raise OSError("Die Verbindung brach ab")
            os.replace(target + ".neu", target)
            return r.headers.get("ETag")
    except urllib.error.HTTPError as e:
        if e.code == 304:
            return etag
        raise


def full(config: dict, url: str) -> str:
    return config["url"] + url if url.startswith("/") else url


def ask(config: dict, path: str, body: dict | None = None, method: str = "GET", etag: str | None = None, timeout: float = TIMEOUT_S) -> tuple[dict | None, str | None]:
    """Antwort und ETag; ohne Antwort hat sich seit `etag` nichts geändert."""
    if not config.get("url"):
        raise NamarrFehler("Namarr ist noch nicht eingerichtet.")
    headers = {"Authorization": f"Bearer {config.get('token', '')}", **({"If-None-Match": etag} if etag else {}), **({"Content-Type": "application/json"} if body is not None else {})}
    request = urllib.request.Request(config["url"] + path, json.dumps(body).encode() if body is not None else None, headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as r:
            return json.load(r), r.headers.get("ETag")
    except urllib.error.HTTPError as e:
        if e.code == 304:
            return None, etag
        try:
            reason = str(json.load(e).get("error", ""))
        except (OSError, ValueError, AttributeError):
            reason = ""
        print(path, e, reason, file=sys.stderr, flush=True)
        raise NamarrFehler({
            401: "Namarr nimmt den Schlüssel nicht an.",
            403: "Namarr nimmt den Schlüssel nicht an.",
            404: "Das gibt es in Namarr nicht mehr.",
        }.get(e.code, f"Namarr meldet einen Fehler ({e.code})."), e.code, reason) from e
    except (OSError, ValueError, http.client.HTTPException) as e:
        print(path, e, file=sys.stderr, flush=True)
        raise NamarrFehler("Namarr antwortet nicht. Ist der Server an?") from e
