#!/usr/bin/env python3
"""Spielt einen Film mit mpv und bedient ihn mit dem Controller.

film.py <Auftrag als JSON oder als Datei>: {"url", "title", "start", "languages", "subtitle", "subtitles", "result", "file", "namarr",
"private", "headers", "meta", "series", "pieces"}
Nach `result` schreibt es beim Beenden, bei welcher Sekunde der Film stand und welcher Untertitel
wie weit verschoben war; als "start" und "subtitle" geht es das nächste Mal dort weiter.
Mit `series` ({"source", "dirs", "args"}) lassen sich Vorspann und Rückblick überspringen, und nach einer Folge läuft die nächste.
Mit `pieces` steckt Werbung im Stream; dann entsteht die Abspielliste hier (stuecke.py).
"""
import fcntl
import glob
import json
import os
import re
import select
import signal
import socket
import struct
import subprocess
import sys
import threading
import time

from cec import Inbox
from folgen import sections, times
from namarr import NamarrFehler, ask, full, read_config
from stuecke import OPTIONS, Pieces

APP = "io.mpv.Mpv"
# Dieser Ordner heißt innerhalb und außerhalb des Flatpaks gleich.
SOCKET = os.path.expanduser(f"~/.var/app/{APP}/cache/heimspiel.sock")
SHOW_S = 3.5
RESCAN_S = 2

EVENT = struct.Struct("llHHi")
KEY, ABS = 1, 3
SOUTH, EAST, NORTH, WEST, L1, R1, SELECT, START = 0x130, 0x131, 0x133, 0x134, 0x136, 0x137, 0x13A, 0x13B
BUTTONS = {SOUTH: "pause", EAST: "ende", NORTH: "ton", WEST: "text", L1: "kapitel-", R1: "kapitel+", START: "zeigen", SELECT: "zeigen"}
HAT_X, HAT_Y, ABS_Z, ABS_RZ = 0x10, 0x11, 2, 5
ABS_X, ABS_Y = 0, 1
# Ab hier zählt der linke Stick als gedrückt, darunter wieder als losgelassen.
STICK_ON, STICK_OFF = 0.6, 0.4
TRIGGER_ON = 0.5
REPEAT_FIRST_S, REPEAT_S = 0.45, 0.18
SHIFT = {"zurück": -0.1, "vor": 0.1}
# Die Fernbedienung des Fernsehers hat nur diese Tasten.
REMOTE_MENU = {"links": "zurück", "rechts": "vor", "ok": "pause", "play": "pause", "zurück": "ende"}
REMOTE = {**REMOTE_MENU, "hoch": "zeigen", "runter": "text"}
# So lange wird auf weitere Sprünge gewartet, bevor neu geladen wird.
JUMP_S = 0.5
SEEK = {"zurück": -10, "vor": 10, "weit zurück": -60, "weit vor": 60}
LANGUAGES = {"de": "Deutsch", "deu": "Deutsch", "ger": "Deutsch", "en": "Englisch", "eng": "Englisch", "fr": "Französisch", "fra": "Französisch", "fre": "Französisch",
             "es": "Spanisch", "spa": "Spanisch", "it": "Italienisch", "ita": "Italienisch", "ja": "Japanisch", "jpn": "Japanisch"}
# Farben für mpvs Einblendungen stehen als Blau-Grün-Rot.
ACCENT, MUTED = "1F6AFF", "C4CCCF"
MENU_ROWS = 8
# Wonach man suchen kann, wenn es im Film fehlt, und wie Dateien dieselbe Sprache nennen.
SEARCHABLE = {"de": ("de", "deu", "ger"), "en": ("en", "eng")}
# Namarr sucht, lädt und passt die Zeiten an; das darf dauern.
SEARCH_S = 90
NOT_FOUND = {
    "none-found": "nichts gefunden", "not-set-up": "in Namarr einrichten", "daily-limit": "heute keine mehr frei", "timeout": "dauert, später nochmal",
    "access-refused": "Zugang abgelehnt", "unavailable": "OpenSubtitles antwortet nicht", "file-missing": "Datei fehlt", "file-error": "nicht speicherbar",
}
FORCED = "nur Fremdsprachiges"
ENGLISH = SEARCHABLE["en"]
# Kommentarspuren sind kein Untertitel zum Film; Fassungen für Gehörlose nur, wenn es sonst keine gibt.
COMMENTARY = re.compile(r"comment|kommentar", re.I)
DEAF = re.compile(r"\b(sdh|cc|hi)\b|gehörlos|hörgeschädigt|hearing", re.I)
STEAM_PAD = (0x28DE, 0x11FF)
# So lange steht der Hinweis auf die nächste Folge im Abspann.
CARD_SHOW_S = 10
# Wie lange vor dem Wechsel gewarnt wird, wenn der Abspann sicher das Letzte ist, und sonst vor dem Ende der Datei.
NEXT_S, NEXT_END_S = 10, 20
# So lange vor dem Ende wird die nächste Folge vorbereitet.
PREPARE_S = 90
# Nach so vielen Folgen, ohne dass jemand etwas drückt, geht es nicht mehr von allein weiter.
ALONE_MAX = 3


def clock(seconds: float) -> str:
    s = max(0, int(seconds))
    return f"{s // 3600}:{s // 60 % 60:02}:{s % 60:02}"


def box(x0: float, y0: float, x1: float, y1: float, color: str, alpha: str) -> str:
    return f"{{\\an7\\pos(0,0)\\bord0\\shad0\\1c&H{color}&\\1a&H{alpha}&\\p1}}m {x0:.0f} {y0:.0f} l {x1:.0f} {y0:.0f} {x1:.0f} {y1:.0f} {x0:.0f} {y1:.0f}{{\\p0}}"


# Steams eigene Schrift liegt nicht auf dem Gerät; diese kommt ihr am nächsten. Bei gleicher Angabe fällt sie kleiner aus.
FONT, FONT_SCALE = "Noto Sans", 1.17


def line(x: float, y: float, align: int, size: int, words: str, color: str = "F4F1EE") -> str:
    return f"{{\\an{align}\\pos({x:.0f},{y})\\fn{FONT}\\fs{size * FONT_SCALE:.0f}\\bord1.5\\3c&H000000&\\shad0\\1c&H{color}&}}{words}"


def clean(words: str) -> str:
    return words.replace("\\", "").replace("{", "(").replace("}", ")")


class Pads:
    """Alle Controller, oder nur die von Steam bereitgestellten, falls es sie gibt; sonst zählte jeder Druck doppelt."""

    def __init__(self):
        self.open: dict[str, int] = {}
        self.triggers: dict = {}
        self.sticks: dict = {}
        self.tilted: dict[int, str | None] = {}
        self.held: str | None = None
        self.next = self.scanned = 0.0

    @staticmethod
    def _ioctl(fd: int, number: int, size: int) -> bytes:
        return fcntl.ioctl(fd, 2 << 30 | size << 16 | 0x45 << 8 | number, bytes(size))

    def scan(self):
        self.scanned = time.monotonic()
        found = {}
        for path in glob.glob("/dev/input/event*"):
            try:
                fd = self.open.get(path) or os.open(path, os.O_RDONLY | os.O_NONBLOCK)
            except OSError:
                continue
            try:
                keys = self._ioctl(fd, 0x20 + KEY, 96)
                _, vendor, product, _ = struct.unpack("4H", self._ioctl(fd, 0x02, 8))
                if keys[SOUTH // 8] >> SOUTH % 8 & 1:
                    found[path] = (fd, (vendor, product) == STEAM_PAD)
                    continue
            except OSError:
                pass
            self._forget(path, fd)
        steam = any(is_steam for _, is_steam in found.values())
        for path, (fd, is_steam) in found.items():
            if is_steam or not steam:
                self.open[path] = fd
            else:
                self._forget(path, fd)

    def _forget(self, path: str, fd: int):
        """Der Controller ist weg oder zählt nicht mehr. Was er hielt, lässt niemand mehr los, und seine Nummer bekommt der nächste."""
        os.close(fd)
        if self.open.pop(path, None) is None:
            return
        self.triggers = {k: v for k, v in self.triggers.items() if k[0] != fd}
        self.sticks = {k: v for k, v in self.sticks.items() if k[0] != fd}
        self.tilted.pop(fd, None)
        self.hold(None)

    def hold(self, action: str | None):
        self.held, self.next = action, time.monotonic() + REPEAT_FIRST_S

    def _trigger(self, fd: int, code: int, value: int) -> bool | None:
        """Ob ein Schultertrigger gerade über die Schwelle ging (True) oder zurück (False)."""
        if (fd, code) not in self.triggers:
            top = struct.unpack("6i", self._ioctl(fd, 0x40 + code, 24))[2] or 255
            self.triggers[fd, code] = [top, False]
        state = self.triggers[fd, code]
        on = value > state[0] * TRIGGER_ON
        if on == state[1]:
            return None
        state[1] = on
        return on

    def _stick(self, fd: int, code: int, value: int) -> str | None | bool:
        """Der linke Stick als Steuerkreuz: neue Richtung, None beim Loslassen, False ohne Änderung."""
        if (fd, code) not in self.sticks:
            _, low, high, *_ = struct.unpack("6i", self._ioctl(fd, 0x40 + code, 24))
            self.sticks[fd, code] = [(low + high) / 2, (high - low) / 2 or 1, 0.0]
        middle, reach, _ = axis = self.sticks[fd, code]
        axis[2] = (value - middle) / reach
        x, y = (self.sticks.get((fd, c), (0, 1, 0.0))[2] for c in (ABS_X, ABS_Y))
        before = self.tilted.get(fd)
        # Wer schon in eine Richtung drückt, bleibt dabei, auch wenn der Stick etwas schräg steht.
        if before and abs(x if before in ("vor", "zurück") else y) > STICK_OFF:
            return False
        now = None
        if max(abs(x), abs(y)) > STICK_ON:
            now = ("vor" if x > 0 else "zurück") if abs(x) > abs(y) else ("hoch" if y < 0 else "runter")
        if now == before:
            return False
        self.tilted[fd] = now
        return now

    def actions(self, fd: int) -> list[str]:
        out = []
        try:
            data = os.read(fd, EVENT.size * 64)
        except BlockingIOError:
            return out
        except OSError:
            # Controller aus oder Akku leer
            self._forget(next(p for p, f in self.open.items() if f == fd), fd)
            return out
        for _, _, kind, code, value in EVENT.iter_unpack(data[: len(data) // EVENT.size * EVENT.size]):
            action, down = None, False
            if kind == KEY and code in BUTTONS and value == 1:
                out.append(BUTTONS[code])
            elif kind == ABS and code == HAT_X:
                action, down = "vor" if value > 0 else "zurück", value != 0
            elif kind == ABS and code == HAT_Y:
                action, down = "hoch" if value < 0 else "runter", value != 0
            elif kind == ABS and code in (ABS_X, ABS_Y):
                tilt = self._stick(fd, code, value)
                if tilt is False:
                    continue
                action, down = tilt, bool(tilt)
            elif kind == ABS and code in (ABS_Z, ABS_RZ):
                on = self._trigger(fd, code, value)
                if on is None:
                    continue
                action, down = "weit vor" if code == ABS_RZ else "weit zurück", on
            if down:
                out.append(action)
                self.hold(action)
            elif action or (kind == ABS and code in (HAT_X, HAT_Y, ABS_X, ABS_Y)):
                self.hold(None)
        return out

    def repeat(self) -> list[str]:
        if self.held and time.monotonic() >= self.next:
            self.next = time.monotonic() + REPEAT_S
            return [self.held]
        return []


class Awake:
    """Hält Steams Bildschirmschoner und Ruhezustand fern, solange etwas läuft: Beim Schauen drückt lange niemand eine Taste."""
    def __init__(self):
        self.on, self.saver, self.cookie = False, None, 0

    def set(self, on: bool):
        if on == self.on:
            return
        self.on = on
        try:
            if not self.saver:
                import dbus
                self.saver = dbus.Interface(dbus.SessionBus().get_object("org.freedesktop.ScreenSaver", "/org/freedesktop/ScreenSaver"), "org.freedesktop.ScreenSaver")
            # Die Sperre gilt, solange diese Verbindung steht, und endet von selbst mit dem Player.
            if on:
                self.cookie = self.saver.Inhibit("Heimspiel", "Wiedergabe", timeout=2)
            else:
                self.saver.UnInhibit(self.cookie, timeout=2)
        except Exception as e:  # Ohne dbus oder außerhalb des Game Mode spielt der Film trotzdem.
            print(f"Bildschirmschoner: {e}", file=sys.stderr)


def source_of(job: dict):
    """Woher die Folge kommt; erst hier geladen, weil Filme und Trailer es nicht brauchen."""
    if job["series"]["source"] == "stremio":
        from stremio import Stremio as Source
    elif job["series"]["source"] == "rubriken":
        from rubriken import Rubriken as Source
    else:
        from filme import Filme as Source
    return Source(*job["series"]["dirs"])


def with_pieces(job: dict) -> dict:
    if job.get("pieces"):
        job["pieces"] = Pieces(job["url"], os.path.dirname(SOCKET))
    return job


class Series:
    """Was um die laufende Folge herum liegt. Alles, was dauert, läuft nebenher."""

    def __init__(self, job: dict):
        self.job = job
        self.known: dict = {}
        self.next: dict | None = None
        self.next_job: dict | None = None
        self.preparing = self.failed = False
        if job.get("series"):
            threading.Thread(target=self._look, daemon=True).start()

    def _look(self):
        try:
            found = source_of(self.job).around(*self.job["series"]["args"])
            if found:
                self.next = found["next"]
                self.known = times(found["imdb"], found["season"], found["episode"], found.get("segments"))
        except Exception as e:  # Ohne das alles läuft die Folge trotzdem.
            print(f"Folgen: {type(e).__name__}", file=sys.stderr, flush=True)

    def prepare(self):
        if not self.next or self.preparing:
            return
        self.preparing = True

        def run():
            like = self.job["series"].get("like")
            try:
                self.next_job = with_pieces(source_of(self.job).next_job(*self.next["args"], self.next["name"], *([like] if like else [])))
            except Exception as e:
                print(f"Nächste Folge: {type(e).__name__}", file=sys.stderr, flush=True)
                self.failed = True

        threading.Thread(target=run, daemon=True).start()


class Player:
    def __init__(self, job: dict, process: subprocess.Popen):
        self.process = process
        self.sock: socket.socket | None = None
        self.buffer = b""
        self.alone = 0
        self.drawn: dict[int, str] = {}
        self.ticked = time.monotonic()
        self.audio: str | None = None
        # Zuletzt mit der Fernbedienung bedient: Dann heißen die Tasten in den Hinweisen anders.
        self.by_remote = False
        self.begin(job)

    def begin(self, job: dict):
        self.job = job
        self.state: dict = {"pause": False, "time-pos": job.get("start") or 0, "duration": 0, "track-list": [], "sub-delay": 0, "chapter-list": [], "eof-reached": False}
        self.series = Series(job)
        # Nur bei Streams mit Werbung: wo die geladene Abspielliste beginnt, wohin gesprungen werden soll und ab wann.
        self.pieces: Pieces | None = job.get("pieces") or None
        self.base = 0.0
        self.target: float | None = None
        self.due = 0.0
        if self.pieces:
            self.state.update({"duration": self.pieces.total, "demuxer-cache-state": {}})
        # Vorspann oder Rückblick, in dem wir stecken.
        self.skip: tuple | None = None
        # Ob der Knopf zum Überspringen dasteht: solange Vorspann oder Rückblick läuft, außer jemand räumt ihn mit B weg.
        self.offered = False
        # Abspann: wie lange die Karte schon steht, ob sie zu sehen ist, ob jemand sie weggedrückt oder die Folge verlangt hat.
        self.waited = self.left = 0.0
        self.card = self.dismissed = self.wanted_next = False
        self.loading = False
        self.until = 0.0
        self.note = ""
        self.menu = False
        self.unsent = job.get("subtitles", [])
        self.missing = len(self.unsent)
        # Selbst gewählt (oder ausgeschaltet) gilt; sonst folgt der Untertitel dem Ton.
        self.touched = False
        # Suche nach fehlenden Untertiteln: angewählte Sprache, was je Sprache herauskam, fertige Antworten.
        self.wanted: str | None = None
        self.searches: dict[str, str] = {}
        self.asked: set[str] = set()
        self.found: list[tuple[str, str | None, str]] = []

    def connect(self):
        while self.process.poll() is None:
            sock = socket.socket(socket.AF_UNIX)
            try:
                sock.connect(SOCKET)
            except OSError:
                sock.close()
                time.sleep(0.1)
                continue
            self.sock = sock
            for i, name in enumerate(self.state, 1):
                self.send("observe_property", i, name)
            for key, action in {"ESC": "script-message ende", "BS": "script-message ende", "ENTER": "script-message pause", "LEFT": "seek -10", "RIGHT": "seek 10", "UP": "seek 60", "DOWN": "seek -60"}.items():
                self.send("keybind", key, action)
            if self.job.get("private"):
                self.send("set_property", "http-header-fields", [f"{k}: {v}" for k, v in (self.job.get("headers") or {}).items()])
                self.send("loadfile", self.job["url"])
            if self.pieces:
                for key, action in {"LEFT": "zurück", "RIGHT": "vor", "UP": "weit vor", "DOWN": "weit zurück"}.items():
                    self.send("keybind", key, f'script-message "{action}"')
            self.show()
            return

    def jump(self, by: float):
        """Sprung in einem Stream mit Werbung: Was schon geladen ist, findet mpv selbst, sonst beginnt die Liste dort neu."""
        at = self.state["time-pos"] if self.target is None else self.target
        self.target = self.state["time-pos"] = max(0.0, min(at + by, self.pieces.total - 10))
        # Mehrmals gedrückt soll ein einziger Sprung werden.
        self.due = time.monotonic() + JUMP_S
        self.show()

    def land(self):
        if self.target is None or time.monotonic() < self.due:
            return
        to, self.target = self.target, None
        there = to - self.base
        ranges = (self.state.get("demuxer-cache-state") or {}).get("seekable-ranges") or []
        if not self.loading and any(r["start"] <= there <= r["end"] - 1 for r in ranges):
            return self.send("seek", there, "absolute")
        address = self.cut(to)
        self.loading = True
        self.send("set_property", "start", "0")
        self.send("loadfile", address)

    def cut(self, at: float) -> str:
        address, self.base = self.pieces.start(at)
        self.state["demuxer-cache-state"] = {}
        return address

    def send(self, *command):
        try:
            self.sock.sendall(json.dumps({"command": command}).encode() + b"\n")
        except OSError:
            pass

    def read(self) -> bool:
        try:
            data = self.sock.recv(65536)
        except OSError:
            return False
        *lines, self.buffer = (self.buffer + data).split(b"\n")
        for line in filter(None, lines):
            event = json.loads(line)
            if event.get("event") == "start-file":
                self.loading = False
            elif event.get("event") == "file-loaded" and self.job.get("private"):
                # Zwischen zwei Folgen soll es offen bleiben.
                self.send("set_property", "force-window", "yes")
            elif event.get("event") == "client-message" and event.get("args", [None])[0] in ("ende", "pause", *SEEK):
                self.press(event["args"][0])
            elif event.get("event") == "property-change" and event.get("data") is not None and not self.loading:
                if self.pieces and event["name"] == "duration":
                    continue
                if self.pieces and event["name"] == "time-pos":
                    if self.target is not None:
                        continue
                    event["data"] += self.base
                if event["name"] == "pause" and event["data"] != self.state["pause"]:
                    self.show()
                if event["name"] == "track-list" and not any(t.get("selected") for t in event["data"]):
                    # Beim Beenden wählt mpv alles ab; gemerkt werden soll, was zuletzt lief.
                    continue
                self.state[event["name"]] = event["data"]
                if self.unsent and self.state["track-list"]:
                    # Erst jetzt und mit Sprache: Aus einer Webadresse liest mpv sie nicht heraus und zeigte den ersten immer an.
                    for s in self.unsent:
                        self.send("sub-add", s["url"], "auto", FORCED if s.get("forced") else s.get("title") or "aus Datei", s["language"])
                    self.unsent = []
                if event["name"] == "track-list":
                    self.choose_subtitle()
            elif event.get("event") == "seek":
                self.show(self.note)
        return bool(data)

    def show(self, note: str = ""):
        self.until, self.note = time.monotonic() + SHOW_S, note

    def tracks(self, kind: str) -> list[dict]:
        return [t for t in self.state["track-list"] if t["type"] == kind]

    @staticmethod
    def label(track: dict) -> str:
        name = LANGUAGES.get(track.get("lang", ""), track.get("lang") or f"Spur {track['id']}")
        return "  ·  ".join(filter(None, (name, track.get("title") or ("im Film" if track["type"] == "sub" else ""), FORCED if track.get("forced") else "")))

    def next_audio(self):
        tracks = self.tracks("audio")
        if not tracks:
            return self.show("Ton: keiner vorhanden")
        now = next((i for i, t in enumerate(tracks) if t.get("selected")), -1)
        pick = tracks[(now + 1) % len(tracks)]
        self.audio = pick.get("lang")
        self.send("set_property", "aid", pick["id"])
        self.show(f"Ton: {self.label(pick)}")

    def choose_subtitle(self):
        """Der von letztem Mal, sonst der passende zum Ton. Läuft bei jeder neuen Spur: Beigelegte kommen erst nach und nach."""
        saved = self.job.get("subtitle")
        if self.touched or saved is False:
            return
        # Seit dem letzten Mal können welche dazugekommen sein: Die Nummer allein reicht nicht.
        same = [t for t in self.tracks("sub") if "lang" not in saved or (t.get("lang"), t.get("title")) == (saved["lang"], saved.get("title"))] if saved else []
        if not same and saved and saved.get("carried"):
            # In der Folge davor so gewählt: Hier heißt er vielleicht anders, die Sprache soll bleiben.
            same = [t for t in self.tracks("sub") if t.get("lang") == saved["lang"]]
        pick = next((t for t in same if t["id"] == saved["id"]), same[0]) if same else self.fitting()
        now = self.subtitle()
        if (pick or {}).get("id") != (now or {}).get("id"):
            self.send("set_property", "sid", pick["id"] if pick else "no")
            if saved:
                # Die gemerkte Verschiebung passt nur zum gemerkten Untertitel.
                self.send("set_property", "sub-delay", saved.get("delay") or 0 if same else 0)

    def fitting(self) -> dict | None:
        """Zu unserem Ton nur, was fremde Dialoge übersetzt. Zu fremdem Ton der ganze Text auf Englisch; Deutsch nur, wenn der Ton nicht Englisch ist."""
        audio = next((self.language(t) for t in self.tracks("audio") if t.get("selected")), "")
        ours = self.job["languages"]
        if audio in ("", "und"):
            return None
        subs = [t for t in self.tracks("sub") if not COMMENTARY.search(t.get("title") or "")]
        partial = lambda t: bool(t.get("forced") or t.get("title") == FORCED)
        if audio in ours:
            return next((t for t in subs if partial(t) and self.language(t) in ours), None)
        for wanted in (ENGLISH,) if audio in ENGLISH else (ENGLISH, ours):
            whole = [t for t in subs if not partial(t) and self.language(t) in wanted]
            if whole:
                # Was im Film selbst steckt, passt sicher zu den Zeiten.
                return min(whole, key=lambda t: (bool(t.get("external")), bool(DEAF.search(t.get("title") or ""))))
            if wanted is ENGLISH and "en" in self.searchable() and "en" not in self.searches and not self.unsent and len([t for t in subs if t.get("external")]) >= self.missing:
                self.search("en")
        return None

    @staticmethod
    def language(track: dict) -> str:
        return (track.get("lang") or "").lower().split("-")[0]

    def subtitle(self) -> dict | None:
        return next((t for t in self.tracks("sub") if t.get("selected")), None)

    def searchable(self) -> list[str]:
        """Sprachen, die der Film noch nicht als ganzen Text hat."""
        if not self.job.get("namarr"):
            return []
        there = {t.get("lang") for t in self.tracks("sub") if not (t.get("forced") or t.get("title") == FORCED)}
        return [language for language, names in SEARCHABLE.items() if there.isdisjoint(names)]

    def search(self, language: str):
        if self.searches.get(language) == "":
            return
        self.searches[language] = ""

        def run():
            try:
                config = read_config(self.job["namarr"])
                answer, _ = ask(config, f"/api/library/files/{int(self.job['file'])}/subtitles", {"language": language}, "POST", timeout=SEARCH_S)
                self.found.append((language, full(config, answer["url"]) if answer.get("url") else None, "nicht abspielbar"))
            except NamarrFehler as e:
                self.found.append((language, None, NOT_FOUND.get(e.reason, "geht gerade nicht")))

        threading.Thread(target=run, daemon=True).start()

    def take_found(self):
        while self.found:
            language, url, problem = self.found.pop(0)
            if url:
                del self.searches[language]
                self.wanted = None
                # Hat inzwischen jemand selbst gewählt, kommt der von allein gesuchte nur ins Menü.
                asked = language in self.asked
                self.send("sub-add", url, "select" if asked else "auto", "aus Datei", language)
                if asked:
                    self.send("set_property", "sub-delay", 0)
                    self.show(f"Untertitel: {LANGUAGES[language]}")
            else:
                self.searches[language] = problem

    def choices(self) -> tuple[list, int]:
        """Zeilen des Menüs (aus, Spuren, Sprachen zum Suchen) und welche angewählt ist."""
        # Was wir lesen, steht vorn: Manche Filme bringen zwei Dutzend Sprachen mit.
        common = [*ENGLISH, *SEARCHABLE["de"]]
        rows = [None, *sorted(self.tracks("sub"), key=lambda t: self.language(t) not in common), *self.searchable()]
        if self.wanted in rows[1:]:
            return rows, rows.index(self.wanted)
        return rows, next((i for i, t in enumerate(rows) if isinstance(t, dict) and t.get("selected")), 0)

    def in_menu(self, action: str):
        """Untertitel wählen, verschieben und suchen, während der Film weiterläuft."""
        if action in ("hoch", "runter"):
            choices, now = self.choices()
            at = max(0, min(len(choices) - 1, now + (1 if action == "runter" else -1)))
            self.wanted = choices[at] if isinstance(choices[at], str) else None
            if not self.wanted and choices[at] is not self.subtitle():
                self.touched = True
                self.send("set_property", "sid", choices[at]["id"] if choices[at] else "no")
                # Die Verschiebung passte nur zum vorigen.
                self.send("set_property", "sub-delay", 0)
        elif action == "pause" and self.wanted:
            self.touched = True
            self.asked.add(self.wanted)
            self.search(self.wanted)
        elif action in SHIFT:
            if self.subtitle() and not self.wanted:
                self.touched = True
                self.send("add", "sub-delay", SHIFT[action])
        elif action in ("ende", "text", "pause"):
            self.menu = False
            self.wanted = None
            self.until = 0

    def press(self, action: str):
        """Was jemand gedrückt hat, im Unterschied zu dem, was von allein geschieht."""
        self.alone = 0
        self.do(action)

    def remote(self, key: str):
        self.by_remote = True
        self.press(REMOTE_MENU.get(key, key) if self.menu else REMOTE[key])

    def do(self, action: str):
        if self.menu:
            self.in_menu(action)
        elif self.card and not self.state["pause"] and action in ("pause", "ende"):
            if action == "pause":
                self.wanted_next = True
            else:
                self.dismissed = True
        elif self.offered and not self.state["pause"] and action in ("pause", "ende"):
            self.offered = False
            if action == "pause":
                self.send("seek", self.skip[1], "absolute")
        elif action == "pause":
            self.send("cycle", "pause")
        elif action == "ende":
            self.send("quit")
        elif action in SEEK and self.pieces:
            self.jump(SEEK[action])
        elif action in SEEK:
            self.send("seek", SEEK[action], "relative")
            self.show()
        elif action.startswith("kapitel"):
            self.send("add", "chapter", 1 if action[-1] == "+" else -1)
            self.show()
        elif action == "ton":
            self.next_audio()
        elif action == "text":
            self.menu = True
        elif action in ("zeigen", "hoch", "runter"):
            self.offered = bool(self.skip)
            self.show()

    def tick(self):
        """Vorspann, Abspann und Folgenwechsel; einmal je Runde."""
        self.land()
        now = time.monotonic()
        passed, self.ticked = now - self.ticked, now
        at, total = self.state["time-pos"], self.state["duration"]
        if self.loading or not total or not self.job.get("series"):
            return
        found = sections(self.state["chapter-list"], self.series.known, total)
        # Kurz vor dem Ende lohnt der Sprung nicht mehr.
        skip = next((s for s in found["skips"] if s[0] <= at < s[1] - 3), None)
        if skip != self.skip:
            self.skip, self.offered = skip, bool(skip)
        ended, left = self.state["eof-reached"], total - at
        in_credits = found["credits"] is not None and at >= found["credits"]
        if not in_credits and left > NEXT_END_S and not ended:
            self.waited, self.dismissed = 0.0, False
        if left < PREPARE_S or in_credits:
            self.series.prepare()
        there = bool(self.series.next) and not self.series.failed
        self.card = there and not self.dismissed and (in_credits and (found["last"] or self.waited < CARD_SHOW_S) or left <= NEXT_END_S)
        if self.card and not self.state["pause"]:
            self.waited += passed
        # Bis dahin läuft der Abspann; ohne sicheren Abspann bis zum Ende der Datei.
        self.left = min(left, NEXT_S - self.waited if in_credits and found["last"] else left)
        alone = there and not self.dismissed and self.alone < ALONE_MAX and (ended or self.card and self.left <= 0)
        if self.wanted_next or alone:
            self.series.prepare()
            if self.series.next_job:
                return self.advance(by_itself=not self.wanted_next)
            if not self.series.failed:
                return
        if self.wanted_next and self.series.failed:
            self.wanted_next = False
            self.show("Die nächste Folge lässt sich nicht abspielen")
        if ended:
            self.send("quit")

    def advance(self, by_itself: bool):
        """Weiter mit der nächsten Folge im selben Fenster."""
        self.save(done=True)
        job, track = self.series.next_job, self.subtitle()
        job["languages"] = self.job["languages"]
        if self.touched and job.get("subtitle") is None:
            job["subtitle"] = {"id": track["id"], "delay": 0, "lang": track.get("lang"), "title": track.get("title"), "carried": True} if track else False
        self.alone = self.alone + 1 if by_itself else 0
        self.begin(job)
        # Was noch von der vorigen Folge gemeldet wird, gehört nicht zu dieser.
        self.loading = True
        address = self.cut(job["start"]) if self.pieces else job["url"]
        languages = [*([self.audio] if self.audio else []), *job["languages"]]
        saved = job.get("subtitle")
        for name, value in {
            "start": "0" if self.pieces else str(job["start"]), "title": job["title"], "aid": "auto", "alang": ",".join(languages), "sid": "no",
            "sub-delay": saved.get("delay") or 0 if saved else 0, "pause": False,
            "http-header-fields": [f"{k}: {v}" for k, v in (job.get("headers") or {}).items()],
        }.items():
            self.send("set_property", name, value)
        self.send("loadfile", address)
        self.show()

    def draw(self):
        if not self.state["pause"] and time.monotonic() >= self.until:
            self.note = ""
        bar = not self.menu and (self.state["pause"] or time.monotonic() < self.until)
        self.overlay(1, self.panel() if self.menu else self.bar() if bar else "")
        offer = not self.menu and not self.state["pause"]
        self.overlay(2, self.offer_next() if offer and self.card else self.offer_skip() if offer and self.offered else "")

    def overlay(self, number: int, text: str):
        if text != self.drawn.get(number, ""):
            self.drawn[number] = text
            self.send("osd-overlay", number, "ass-events" if text else "none", text, 1920, 1080)

    def offer_skip(self) -> str:
        """Knopf über der Leiste rechts, wo er weder Untertitel noch Gesichter verdeckt."""
        left, right, y = 1400, 1840, 690
        return "\n".join([
            box(left, y, right, y + 76, "0D0B0B", "28"), box(left, y, left + 8, y + 76, ACCENT, "00"),
            line(left + 40, y + 51, 1, 32, "OK" if self.by_remote else "A", ACCENT), line(left + (106 if self.by_remote else 84), y + 50, 1, 30, self.skip[2]),
        ])

    def offer_next(self) -> str:
        left, right, y = 1180, 1840, 580
        name = clean(self.series.next["name"].split("  ·  ", 1)[-1])
        alone = self.alone < ALONE_MAX
        seconds = max(0, int(self.left + 0.99))
        head = "Nächste Folge" if alone else "Schaust du noch?"
        state = "wird geladen …" if self.wanted_next or alone and self.left <= 0 else f"in {seconds} Sek." if alone and seconds <= NEXT_END_S else ""
        return "\n".join([
            box(left, y, right, y + 186, "0D0B0B", "28"), box(left, y, left + 8, y + 186, ACCENT, "00"),
            line(left + 40, y + 52, 1, 28, head, MUTED), line(right - 36, y + 52, 3, 28, state, ACCENT),
            line(left + 40, y + 106, 1, 38, name if len(name) <= 32 else name[:31] + "…"),
            line(left + 40, y + 160, 1, 26, "OK  Abspielen      Zurück  Schließen" if self.by_remote else "A  Abspielen      B  Schließen", MUTED),
        ])

    def bar(self) -> str:
        """Leiste unten mit Titel, Zeit und Tasten, in den Farben von Heimspiel."""
        now, total = self.state["time-pos"], self.state["duration"] or 1
        left, width, y = 80, 1760, 940
        done = left + width * min(1, now / total)
        ends = time.strftime("%H:%M", time.localtime(time.time() + total - now))
        return "\n".join([
            box(0, 800, 1920, 1080, "0D0B0B", "50"),
            line(left, 910, 1, 46, clean(self.job["title"])),
            line(left + width, 910, 3, 30, clean(self.note) or ("Pause" if self.state["pause"] else ""), ACCENT),
            box(left, y, left + width, y + 8, "FFFFFF", "B0"),
            box(left, y, done, y + 8, ACCENT, "00"),
            line(left, 995, 1, 30, f"{clock(now)}  /  {clock(total)}"),
            line(left + width, 995, 3, 30, f"Endet um {ends}"),
            line(960, 1050, 2, 26, "OK  Pause      ◀ ▶  10 Sek.      ▼  Untertitel      Zurück  Beenden" if self.by_remote else "A  Pause      ◀ ▶  10 Sek.      L2 R2  1 Min.      L1 R1  Kapitel      X  Ton      Y  Untertitel      B  Beenden", MUTED),
        ])

    def panel(self) -> str:
        """Untertitel-Menü oben rechts: Unten bleibt der Untertitel selbst zu sehen."""
        left, right, top, row = 1240, 1860, 60, 58
        tracks = self.tracks("sub")
        chosen = self.subtitle()
        choices, at = self.choices()
        first = max(0, min(at - MENU_ROWS // 2, len(choices) - MENU_ROWS))
        shown = choices[first:first + MENU_ROWS]
        end = top + 100 + row * len(shown)
        delay = round(self.state["sub-delay"], 1)
        out = [box(left, top, right, end + 150, "0D0B0B", "28"), line(left + 40, top + 64, 1, 38, "Untertitel")]
        if len(choices) > MENU_ROWS:
            out.append(line(right - 40, top + 62, 3, 26, f"{at + 1} / {len(choices)}", MUTED))
        for i, track in enumerate(shown):
            y = top + 90 + row * i
            if first + i == at:
                out.append(box(left + 20, y, right - 20, y + row - 6, ACCENT, "00"))
            if isinstance(track, str):
                state = self.searches.get(track)
                words = f"{LANGUAGES[track]} suchen" if state is None else f"{LANGUAGES[track]} wird gesucht …" if not state else f"{LANGUAGES[track]}: {state}"
            else:
                words = self.label(track) if track else "Aus"
            out.append(line(left + 40, y + 40, 1, 30, clean(words if len(words) <= 38 else words[:37] + "…")))
        if self.wanted:
            out.append(line(left + 40, end + 56, 1, 30, "Bei OpenSubtitles", MUTED))
        elif tracks:
            moved = "wie im Original" if not delay else f"{abs(delay):.1f} Sek. {'später' if delay > 0 else 'früher'}".replace(".", ",", 1)
            out.append(line(left + 40, end + 56, 1, 30, "Verschieben", "F4F1EE" if chosen else MUTED))
            out.append(line(right - 40, end + 56, 3, 30, f"◀  {moved}  ▶" if chosen else "–", ACCENT if delay and chosen else MUTED))
        ok, back = ("OK", "Zurück") if self.by_remote else ("A", "B")
        out.append(line((left + right) / 2, end + 120, 2, 24, f"▲ ▼  wählen      {ok}  suchen      {back}  Fertig" if self.wanted else f"▲ ▼  wählen      ◀ ▶  verschieben      {back}  Fertig" if tracks else f"▲ ▼  wählen      {back}  Fertig", MUTED))
        return "\n".join(out)

    def save(self, done: bool = False):
        """`done`: im Abspann weitergegangen, also zu Ende gesehen."""
        # Ohne Dauer ist der Film nie aufgegangen: Den alten Stand nicht überschreiben.
        if not self.job.get("result") or not self.state["duration"]:
            return
        # Auch die Bildadressen eines Addons können einen Schlüssel tragen.
        mode = 0o600 if self.job.get("private") else 0o644
        with open(os.open(self.job["result"] + ".neu", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, mode), "w", encoding="utf-8") as f:
            track = self.subtitle()
            subtitle = {"id": track["id"], "delay": round(self.state["sub-delay"], 1), "lang": track.get("lang"), "title": track.get("title")} if track else False
            if not self.touched:
                # Was von allein lief, wird nächstes Mal wieder passend zum Ton gewählt.
                saved = self.job.get("subtitle")
                subtitle = subtitle or saved if saved else saved
            json.dump({**(self.job.get("meta") or {}), "position": self.state["duration"] if done else self.state["time-pos"], "duration": self.state["duration"], "subtitle": subtitle}, f)
        os.replace(self.job["result"] + ".neu", self.job["result"])


def command(job: dict) -> list[str]:
    languages = ",".join(job["languages"])
    subtitle = job.get("subtitle")
    # Adressen mit Schlüsseln kommen erst über die IPC-Schnittstelle: nicht in die Prozessliste, nicht ins Protokoll,
    # und auch nicht zu yt-dlp, das sie wieder auf der Kommandozeile bekäme.
    source = ["--idle=once", "--no-terminal", "--ytdl=no"] if job.get("private") else ["--", job["url"]]
    return [
        *(job.get("player") or ["flatpak", "run", "--user", APP]), "--no-config", "--fs", "--no-osc", "--osd-level=0", "--no-input-default-bindings",
        # Das Fenster kommt erst mit dem Film, bis dahin steht das Ladebild. Ohne Datei ginge es bei „yes“ gleich auf.
        f"--force-window={'no' if job.get('private') else 'yes'}",
        "--vo=gpu-next", "--gpu-api=vulkan", "--hwdec=auto-safe", "--target-colorspace-hint=auto", "--audio-channels=auto-safe",
        # Am Ende stehen bleiben, bis die nächste Folge da ist.
        *(["--keep-open=yes", "--keep-open-pause=no"] if job.get("series") else []),
        # Ein langsames Netzwerk übersteht so auch Szenen, die mehr brauchen, als gerade ankommt.
        "--cache=yes", "--demuxer-max-bytes=1500MiB", "--demuxer-readahead-secs=300",
        # Den Untertitel wählt der Player selbst (choose_subtitle), passend zum Ton.
        f"--alang={languages}", *([f"--sid={subtitle['id']}", f"--sub-delay={subtitle['delay']}"] if subtitle else ["--sid=no"]),
        f"--start={job.get('start') or 0}", f"--title={job['title']}", f"--input-ipc-server={SOCKET}", *job.get("options", []), *source,
    ]


def end_in_order():
    """„Spiel beenden“ in Steam und Herunterfahren: erst noch aufschreiben, wie weit es war. Ein zweites Signal bricht das nicht ab."""
    def end(*_args):
        signal.signal(signal.SIGTERM, signal.SIG_IGN)
        sys.exit(0)

    signal.signal(signal.SIGTERM, end)


def read_job(arg: str) -> dict:
    """Der Auftrag als JSON, oder die Datei, in der er steht; die wird nur einmal gebraucht."""
    if arg.startswith("{"):
        return json.loads(arg)
    with open(arg, encoding="utf-8") as f:
        job = json.load(f)
    os.remove(arg)
    return job


def main():
    job = read_job(sys.argv[1])
    job["languages"] = job.get("languages") or ["de", "deu", "ger"]
    with_pieces(job)
    os.makedirs(os.path.dirname(SOCKET), exist_ok=True)
    if os.path.exists(SOCKET):
        os.remove(SOCKET)
    began = 0.0
    shown = job
    if job.get("pieces"):
        address, began = job["pieces"].start(job.get("start") or 0)
        shown = {**job, "url": address, "start": 0, "options": [*job.get("options", []), *OPTIONS]}
    process = subprocess.Popen(command(shown))
    player, pads, awake, remote = Player(job, process), Pads(), Awake(), Inbox()
    player.base = began
    end_in_order()
    try:
        player.connect()
        while player.sock and process.poll() is None:
            if time.monotonic() - pads.scanned > RESCAN_S:
                pads.scan()
            ready, _, _ = select.select([player.sock, remote, *pads.open.values()], [], [], 0.1)
            for source in ready:
                if source is player.sock:
                    if not player.read():
                        return
                elif source is remote:
                    for key in remote.read():
                        player.remote(key)
                else:
                    for action in pads.actions(source):
                        player.by_remote = False
                        player.press(action)
            for action in pads.repeat():
                player.press(action)
            player.take_found()
            player.tick()
            player.draw()
            awake.set(not player.state["pause"])
    finally:
        player.save()
        if process.poll() is None:
            process.terminate()
        process.wait(timeout=10)


if __name__ == "__main__":
    main()
