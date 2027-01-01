"""Was eines der Geräte aus den Mediatheken geholt hat, bekommen die anderen fertig aus dem gemeinsamen Ordner (abgleich.py).

Es gibt kein Hauptgerät: Wer merkt, dass eine Liste zu alt ist, holt sie für alle. Währenddessen liegt daneben eine
Notiz, damit nicht zwei dasselbe holen. Ohne Ordner, oder wenn er nicht antwortet, holt jedes Gerät selbst.
"""
import glob
import hashlib
import os
import queue
import re
import threading
import time
from collections.abc import Callable

from ablage import read, write

# Länger darf ein NAS, das gerade nicht antwortet, niemanden aufhalten; danach bleibt es eine Weile außen vor.
ANSWER_S = 3
PAUSE_S = 60
# So lange gilt die Notiz eines Geräts, das vielleicht mittendrin ausging, und so lange wartet ein anderes darauf.
CLAIM_S = 120
WAIT_S = 45
LOOK_S = 0.5
AHEAD_S = 600
KEEP_S = 14 * 24 * 3600
# Andere Regeln ergeben andere Listen: Nur Geräte mit demselben Stand teilen sie.
RULES = ("gemeinsam.py", "mediathek.py", "quellen.py", "rubriken.py", "titel.py")


def rules() -> str:
    here, found = os.path.dirname(os.path.abspath(__file__)), hashlib.sha256()
    for name in RULES:
        with open(os.path.join(here, name), "rb") as f:
            found.update(f.read())
    return found.hexdigest()[:8]


class Gemeinsam:
    def __init__(self, settings: str):
        self.config = os.path.join(settings, "abgleich.json")
        self.rules = rules()
        self.silent_until = 0.0

    def _ask(self, job: Callable, default=None):
        """Ein Ordner im Netz kann minutenlang hängen; dann geht es ohne ihn weiter."""
        if time.monotonic() < self.silent_until:
            return default
        answer: queue.Queue = queue.Queue()

        def work():
            try:
                folder = read(self.config, {}).get("folder")
                # Ist das NAS nicht eingebunden, fehlt der Ordner; dann keinen daneben anlegen.
                answer.put(job(os.path.join(folder, "mediathek")) if folder and os.path.isdir(folder) else default)
            except (OSError, ValueError):
                answer.put(default)

        threading.Thread(target=work, daemon=True).start()
        try:
            return answer.get(timeout=ANSWER_S)
        except queue.Empty:
            self.silent_until = time.monotonic() + PAUSE_S
            return default

    def _file(self, name: str) -> str:
        return f"{re.sub(r'[^a-z0-9]+', '-', name.lower())}-{hashlib.sha256(name.encode()).hexdigest()[:4]}-{self.rules}"

    def newer(self, name: str, held: dict) -> dict:
        """Die Liste der anderen, falls sie neuer ist als `held`."""
        def look(folder):
            path = os.path.join(folder, f"{self._file(name)}.json")
            # Geschrieben wird erst nach dem Holen: Eine ältere Datei kann nichts Neueres enthalten.
            return read(path, None) if os.path.exists(path) and os.path.getmtime(path) > held.get("at", 0) - AHEAD_S else None
        found = self._ask(look)
        return found if isinstance(found, dict) and held.get("at", 0) < found.get("at", 0) <= time.time() + AHEAD_S else held

    def _claim(self, name: str) -> bool | None:
        """True: Dieses Gerät holt. False: Ein anderes ist dabei. None: Es gibt keinen gemeinsamen Ordner."""
        def claim(folder):
            os.makedirs(folder, mode=0o700, exist_ok=True)
            path = os.path.join(folder, f"{self._file(name)}.holt")
            try:
                if abs(time.time() - os.path.getmtime(path)) > CLAIM_S:
                    os.remove(path)
            except FileNotFoundError:
                pass
            try:
                os.close(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
                return True
            except FileExistsError:
                return False
        return self._ask(claim)

    def _release(self, name: str):
        self._ask(lambda folder: os.remove(os.path.join(folder, f"{self._file(name)}.holt")))

    def _share(self, name: str, value: dict):
        def put(folder):
            write(os.path.join(folder, f"{self._file(name)}.json"), value, 0o600)
            for path in glob.glob(f"{glob.escape(folder)}/*"):
                if time.time() - os.path.getmtime(path) > KEEP_S:
                    os.remove(path)
        self._ask(put)

    def renew(self, name: str, age: float, held: dict, fetch: Callable[[], dict]) -> dict:
        """`held`, wenn es jünger als `age` Sekunden ist, sonst die Liste eines anderen Geräts oder eine frisch geholte."""
        fresh = lambda x: time.time() - x.get("at", 0) <= age
        if fresh(held) or fresh(held := self.newer(name, held)):
            return held
        mine, until = self._claim(name), time.monotonic() + WAIT_S
        while mine is False and time.monotonic() < until:
            time.sleep(LOOK_S)
            if fresh(held := self.newer(name, held)):
                return held
            mine = self._claim(name)
        try:
            # Zwischen Nachsehen und Notiz kann ein anderes Gerät fertig geworden sein.
            if mine and fresh(held := self.newer(name, held)):
                return held
            found = fetch()
            if mine is not None:
                self._share(name, found)
            return found
        finally:
            if mine:
                self._release(name)
