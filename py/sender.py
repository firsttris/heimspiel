#!/usr/bin/env python3
"""Spielt Live-TV mit mpv und bedient es mit dem Controller (Umschalten, Senderliste, EPG-Banner).

sender.py <Pfad zur JSON-Auftragsdatei>: {"index", "channels": [{"id", "name", "url", "group", "badge", "programme", "headers", "logo"}], "result", "logos"}
Schreibt beim Beenden nach `result`, welcher Sender zuletzt lief und welche kamen oder nicht.
"""
import json
import os
import select
import socket
import subprocess
import sys
import textwrap
import time

from cec import Inbox
from film import REMOTE_MENU, ACCENT, APP, FONT, LANGUAGES, MUTED, SHOW_S, RESCAN_S, SOCKET, Awake, Pads, box, clean, end_in_order, line
from logos import Logos

GUIDE_ROWS = 7
GUIDE_MIDDLE = 3
SLOT_S = 1800
# So viel Programm steht nebeneinander, und so weit reicht der Auftrag.
SPAN_S = 6 * SLOT_S
AHEAD_S = 6 * 3600
VOL_STEP = 5
AUTO_SKIP_S = 1.5
MAX_AUTO_SKIPS = 5
# mpvs eigene Kennung, für Sender ohne besondere.
USER_AGENT = "libmpv"
# Kacheln der Senderlogos: im Banner, in der gewählten Zeile der Übersicht, in den übrigen und bei den Nachbarn im Banner.
BIG, CHOSEN, SMALL = (270, 162), (166, 100), (66, 40)
# Bilder zu den Sendungen: in der gewählten Zeile und das der nächsten im Banner.
STILL, CARD = (290, 150), (360, 203)
# So breit ist die gewählte Sendung mindestens, auch wenn sie nur kurz dauert.
WIDE = 620
ROW, TALL = 54, 170
# Name und Farbe (BGR) je Art; dieselben wie GENRES in src/tv.ts.
GENRES = {
    "film": ("Film", "FF8BA9"), "series": ("Serie", "FFA25A"), "doc": ("Doku", "B4C32F"), "news": ("Nachrichten", "C2B09F"),
    "kids": ("Kinder", "3ED2FF"), "music": ("Musik", "D06BE9"), "sport": ("Sport", "7AD34F"), "show": ("Shows", "5C9DFF"),
}
GOLD, WHITE, GROUND = "4DC9FF", "F4F1EE", "0A0808"


def hhmm(ts: int) -> str:
    return time.strftime("%H:%M", time.localtime(ts))


def shorten(words: str, limit: int) -> str:
    return words if len(words) <= limit else words[: limit - 1] + "…"


def width(words: str, size: float) -> float:
    """Ungefähre Breite in Zeichenpunkten; mpv verrät sie nicht."""
    ems = sum(0.3 if c in " .,:;'|!ijlIftr()-·" else 0.93 if c in "mwMW—…@%" else 0.7 if c.isupper() else 0.58 for c in words)
    return ems * size * 0.92


def fit(words: str, size: float, space: float) -> str:
    """Kürzt auf den vorhandenen Platz; leer, wenn kaum etwas übrig bliebe."""
    if width(words, size) <= space:
        return words
    while words and width(words + "…", size) > space:
        words = words[:-1]
    return words.rstrip() + "…" if len(words) > 2 else ""


def remaining(seconds: float) -> str:
    minutes = max(1, round(seconds / 60))
    hours, rest = divmod(minutes, 60)
    return f"noch {minutes} Min." if not hours else f"noch {hours} Std. {rest} Min." if rest else f"noch {hours} Std."


def ink(color: str, words: str) -> str:
    return f"{{\\1c&H{color}&}}{clean(words)}"


def tags(show: dict | None) -> list[str]:
    """Art und Note, farbig."""
    genre, rating = GENRES.get((show or {}).get("genre") or ""), (show or {}).get("rating")
    return [*([ink(genre[1], genre[0])] if genre else []), *([ink(GOLD, "★ " + f"{rating:.1f}".replace(".", ","))] if rating else [])]


def joined(parts: list[str], color: str = MUTED) -> str:
    return ink(color, "   ·   ").join(filter(None, parts))


def fade(top: int, bottom: int, steps: list[tuple[float, float]]) -> list[str]:
    """Verlauf über die ganze Breite; `steps`: Stelle von 0 bis 1 und Deckkraft dort. mpv kennt nur Flächen, darum viele schmale."""
    out, high = [], 12
    for y in range(top, bottom, high):
        at = (y - top) / (bottom - top)
        (a, x), (b, z) = next(((p, q) for p, q in zip(steps, steps[1:]) if at <= q[0]), (steps[-2], steps[-1]))
        out.append(box(0, y, 1920, min(bottom, y + high), GROUND, f"{round(255 * (1 - (x + (z - x) * (at - a) / (b - a)))):02X}"))
    return out


def frame(x0: float, y0: float, x1: float, y1: float, color: str, alpha: str, edge: int = 0, round_by: int = 10) -> str:
    """Abgerundete Fläche, mit `edge` orange umrandet."""
    r = min(round_by, (x1 - x0) / 2, (y1 - y0) / 2)
    k = r * 0.45
    shape = (
        f"m {x0 + r:.0f} {y0:.0f} l {x1 - r:.0f} {y0:.0f} b {x1 - k:.0f} {y0:.0f} {x1:.0f} {y0 + k:.0f} {x1:.0f} {y0 + r:.0f} "
        f"l {x1:.0f} {y1 - r:.0f} b {x1:.0f} {y1 - k:.0f} {x1 - k:.0f} {y1:.0f} {x1 - r:.0f} {y1:.0f} "
        f"l {x0 + r:.0f} {y1:.0f} b {x0 + k:.0f} {y1:.0f} {x0:.0f} {y1 - k:.0f} {x0:.0f} {y1 - r:.0f} l {x0:.0f} {y0 + r:.0f} b {x0:.0f} {y0 + k:.0f} {x0 + k:.0f} {y0:.0f} {x0 + r:.0f} {y0:.0f}"
    )
    return f"{{\\an7\\pos(0,0)\\bord{edge}\\3c&H{ACCENT}&\\shad0\\1c&H{color}&\\1a&H{alpha}&\\p1}}{shape}{{\\p0}}"


def bold(x: float, y: float, align: int, size: int, words: str, color: str = WHITE) -> str:
    return line(x, y, align, size, "{\\b1}" + words, color)


def keys(*pairs: tuple[str, str]) -> str:
    """Tastenhilfe unten rechts."""
    return line(1860, 1058, 3, 25, ink(MUTED, "      ").join("{\\b700}" + ink(WHITE, key) + "{\\b0}" + ink(MUTED, "  " + words) for key, words in pairs))


def now_next(channel: dict) -> tuple[dict | None, dict | None]:
    """Was gerade läuft und was danach kommt."""
    now, ahead = time.time(), channel.get("programme") or []
    current = next((p for p in ahead if p["start"] <= now < p["stop"]), None)
    return current, next((p for p in ahead if p["start"] > now), None)


class LivePlayer:
    def __init__(self, job: dict, process: subprocess.Popen):
        self.job = job
        self.process = process
        self.channels: list[dict] = job["channels"]
        self.index: int = max(0, min(int(job.get("index", 0)), len(self.channels) - 1))
        self.cursor: int = self.index
        self.sock: socket.socket | None = None
        self.buffer = b""
        self.state: dict = {"pause": False, "track-list": [], "volume": 100.0, "metadata": {}, "idle-active": False, "osd-dimensions": {}}
        self.logos = Logos(job["logos"]) if job.get("logos") else None
        # Eingeblendete Logos: Nummer -> (x, y, Datei, Breite, Höhe), gewünscht und gezeigt.
        self.wanted: dict[int, tuple] = {}
        self.shown: dict[int, tuple] = {}
        self.until = 0.0
        self.note = ""
        self.error = ""
        self.drawn = ""
        self.menu = False
        # Zuletzt mit der Fernbedienung bedient: Dann heißen die Tasten in den Hinweisen anders.
        self.by_remote = False
        # Gewählte Zeit in der Übersicht; 0 heißt jetzt.
        self.when = 0.0
        self.last_dir = 1
        self.skip_count = 0
        self.skip_at = 0.0
        self.failed: set[str] = set()
        self.worked: set[str] = set()

    @property
    def current(self) -> dict:
        return self.channels[self.index]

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
            # Tastatur-Steuerung als Ergänzung zum Controller.
            for key, action in {
                "ESC": "quit",
                "BS": "quit",
                "ENTER": "cycle pause",
                "UP": "script-message hs-next",
                "DOWN": "script-message hs-prev",
                "PGUP": "script-message hs-next",
                "PGDWN": "script-message hs-prev",
                "LEFT": "add volume -5",
                "RIGHT": "add volume 5",
            }.items():
                self.send("keybind", key, action)
            self.show("Verbinde …")
            return

    def send(self, *command):
        if not self.sock:
            return
        try:
            self.sock.sendall(json.dumps({"command": command}).encode() + b"\n")
        except OSError:
            pass

    def read(self) -> bool:
        data = self.sock.recv(65536)
        *lines, self.buffer = (self.buffer + data).split(b"\n")
        for raw in filter(None, lines):
            event = json.loads(raw)
            kind = event.get("event")
            if kind == "property-change" and event.get("data") is not None:
                name = event["name"]
                if name == "pause" and event["data"] != self.state["pause"]:
                    self.show()
                if name == "volume" and abs(float(event["data"]) - float(self.state["volume"])) >= 1:
                    self.show(f"Lautstärke {int(round(float(event['data'])))} %")
                self.state[name] = event["data"]
            elif kind == "playback-restart":
                self.error = ""
                self.worked.add(self.current["id"])
                self.skip_count = 0
                self.skip_at = 0.0
                if self.note == "Verbinde …":
                    self.note = ""
                self.show()
            elif kind == "end-file":
                if event.get("reason") == "error":
                    self.failed.add(self.current["id"])
                    if len(self.channels) > 1 and self.skip_count < MAX_AUTO_SKIPS:
                        self.skip_count += 1
                        self.skip_at = time.monotonic() + AUTO_SKIP_S
                        self.error = "Nicht erreichbar  ·  schalte weiter …"
                    else:
                        self.skip_at = 0.0
                        self.error = "Stream nicht erreichbar  ·  L1 / R1 für nächsten Sender"
                    self.show()
            elif kind == "client-message":
                args = event.get("args") or []
                if args == ["hs-next"]:
                    self.zap(1)
                elif args == ["hs-prev"]:
                    self.zap(-1)
        return bool(data)

    def show(self, note: str = ""):
        self.until = time.monotonic() + SHOW_S
        if note:
            self.note = note

    def tracks(self, kind: str) -> list[dict]:
        return [t for t in self.state["track-list"] if t.get("type") == kind]

    @staticmethod
    def label(track: dict) -> str:
        name = LANGUAGES.get(track.get("lang", ""), track.get("lang") or f"Spur {track['id']}")
        return "  ·  ".join(filter(None, (name, track.get("title"))))

    def next_audio(self):
        tracks = self.tracks("audio")
        if not tracks:
            return self.show("Ton: keiner vorhanden")
        now = next((i for i, t in enumerate(tracks) if t.get("selected")), -1)
        pick = tracks[(now + 1) % len(tracks)]
        self.send("set_property", "aid", pick["id"])
        self.show(f"Ton: {self.label(pick)}")

    def zap_to(self, target: int, manual: bool = True):
        if not self.channels:
            return
        if manual:
            self.skip_count = 0
        self.skip_at = 0.0
        self.index = target % len(self.channels)
        self.cursor = self.index
        self.error = ""
        ch = self.current
        headers = ch.get("headers") or {}
        # Immer beides setzen, sonst behielte der nächste Sender die Kopfzeilen des vorigen.
        self.send("set_property", "user-agent", headers.get("user-agent") or USER_AGENT)
        self.send("set_property", "referrer", headers.get("referrer") or "")
        self.send("set_property", "pause", False)
        self.send("loadfile", ch["url"], "replace")
        self.send("set_property", "title", ch["name"])
        self.show("Verbinde …")

    def zap(self, delta: int):
        if len(self.channels) > 1:
            self.last_dir = 1 if delta >= 0 else -1
            self.zap_to(self.index + delta, manual=True)
        else:
            self.show()

    def tick(self):
        if self.skip_at and time.monotonic() >= self.skip_at:
            self.skip_at = 0.0
            self.zap_to(self.index + self.last_dir, manual=False)

    def chosen(self) -> tuple[float, dict | None]:
        """Gewählte Zeit und was dann auf dem gewählten Sender läuft."""
        at = max(time.time(), self.when)
        return at, next((p for p in self.channels[self.cursor].get("programme") or [] if p["start"] <= at < p["stop"]), None)

    def in_menu(self, action: str):
        """Programmübersicht: hoch/runter Sender, links/rechts Zeit, L2/R2 blättern, A umschalten, B/Y schließen."""
        now, last = time.time(), len(self.channels) - 1
        if action in ("hoch", "runter"):
            self.cursor = (self.cursor + (1 if action == "runter" else -1)) % len(self.channels)
        elif action in ("weit zurück", "weit vor"):
            self.cursor = max(0, min(last, self.cursor + (-GUIDE_ROWS if action == "weit zurück" else GUIDE_ROWS)))
        elif action in ("vor", "zurück"):
            at, show = self.chosen()
            if action == "vor":
                nxt = show["stop"] if show else at - at % SLOT_S + SLOT_S
                self.when = nxt if nxt < now + AHEAD_S else self.when
            else:
                before = (show["start"] if show else at - at % SLOT_S) - 1
                earlier = next((p["start"] for p in self.channels[self.cursor].get("programme") or [] if p["start"] <= before < p["stop"]), before - SLOT_S + 1)
                self.when = earlier if earlier > now else 0
        elif action == "pause":
            self.menu = False
            if self.cursor != self.index:
                self.zap_to(self.cursor)
            else:
                self.show()
        elif action in ("ende", "text"):
            self.menu = False
            self.until = 0

    def remote(self, key: str):
        """OK öffnet das Programm und schaltet darin um, Play/Pause hält an."""
        self.by_remote = True
        if key == "play" and self.menu:
            return
        self.do("text" if key == "ok" and not self.menu else REMOTE_MENU.get(key, key))

    def do(self, action: str):
        if self.menu:
            self.in_menu(action)
        elif action == "pause":
            self.send("cycle", "pause")
        elif action == "ende":
            self.send("quit")
        elif action in ("kapitel+", "hoch"):
            self.zap(1)
        elif action in ("kapitel-", "runter"):
            self.zap(-1)
        elif action == "ton":
            self.next_audio()
        elif action == "text":
            self.cursor = self.index
            self.when = 0
            self.menu = True
        elif action == "weit vor":
            self.send("add", "volume", VOL_STEP)
        elif action == "weit zurück":
            self.send("add", "volume", -VOL_STEP)
        elif action in ("zeigen", "vor", "zurück"):
            self.show()

    def screen(self) -> tuple[float, float]:
        """Echte Bildpunkte je Zeichenpunkt, waagerecht und senkrecht."""
        size = self.state["osd-dimensions"]
        return (size.get("w") or 1920) / 1920, (size.get("h") or 1080) / 1080

    def logo(self, slot: int, channel: dict, x: float, y: float, size: tuple[int, int]) -> tuple[float, list[str]]:
        """Kachel mit Logo, sonst mit Kürzel. Gibt ihre Breite in Zeichenpunkten und die Zeichnung zurück."""
        sx, sy = self.screen()
        width, height = round(size[0] * sy), round(size[1] * sy)
        wide = width / sx
        path = self.logos.get(channel.get("logo") or "", width, height) if self.logos else None
        if path:
            self.wanted[slot] = (round(x * sx), round(y * sy), path, width, height)
            return wide, []
        return wide, [box(x, y, x + wide, y + size[1], "FFFFFF", "D8"), line(x + wide / 2, round(y + size[1] * 0.68), 2, round(size[1] * 0.45), clean(channel["name"][:3].strip()))]

    def picture(self, slot: int, show: dict | None, right: float, y: float, size: tuple[int, int], kind: str) -> float:
        """Bild zur Sendung, rechtsbündig. Gibt zurück, wie breit es ist; ohne Bild 0."""
        sx, sy = self.screen()
        width, height = round(size[0] * sy), round(size[1] * sy)
        path = self.logos.get((show or {}).get("icon") or "", width, height, kind) if self.logos else None
        if not path:
            return 0
        self.wanted[slot] = (round(right * sx) - width, round(y * sy), path, width, height)
        return width / sx

    def prepare(self):
        """Holt die Logos der Nachbarn, damit sie beim Umschalten und Blättern schon da sind."""
        if not self.logos:
            return
        _, sy = self.screen()
        sizes, reach = ((SMALL, CHOSEN), GUIDE_ROWS) if self.menu else ((SMALL, BIG), 3)
        middle = self.cursor if self.menu else self.index
        for step in range(min(reach, len(self.channels) // 2), 0, -1):
            for at in (middle - step, middle + step):
                for size in sizes:
                    self.logos.get(self.channels[at % len(self.channels)].get("logo") or "", round(size[0] * sy), round(size[1] * sy))

    def place(self):
        for slot in [n for n in self.shown if n not in self.wanted]:
            self.send("overlay-remove", slot)
        for slot, (x, y, path, width, height) in self.wanted.items():
            if self.shown.get(slot) != self.wanted[slot]:
                self.send("overlay-add", slot, x, y, path, 0, "bgra", width, height, 4 * width)
        self.shown = self.wanted

    def draw(self):
        self.wanted = {}
        self.prepare()
        # Radio hat kein Bild, das man verdecken könnte.
        stay = self.current.get("radio") or self.state["pause"] or bool(self.error) or self.state["idle-active"]
        if not stay and time.monotonic() >= self.until:
            self.note = ""
        text = self.panel() if self.menu else self.bar() if stay or time.monotonic() < self.until else ""
        if text != self.drawn:
            self.drawn = text
            self.send("osd-overlay", 1, "ass-events" if text else "none", text, 1920, 1080)
        self.place()

    def corner(self, words: str) -> list[str]:
        """Oben rechts: was läuft und wie spät es ist."""
        # Auf dunklem Grund, weil viele Sender ihr Logo genau dort haben.
        return [frame(1860 - 172 - width(words, 32), 40, 1860, 100, "0D0B0B", "20", 0, 30),
                bold(1834, 84, 3, 32, ink("3651FF", "●  ") + ink(WHITE, f"{words}      {time.strftime('%H:%M')}"))]

    def song(self) -> str:
        """Was das Radio gerade spielt, wenn der Sender es mitschickt."""
        about = self.state["metadata"] or {}
        words = str(about.get("icy-title") or "").strip(" -") if self.current.get("radio") else ""
        return fit(words, 31, 1000)

    def bar(self) -> str:
        """Einblendung unten: Sender, laufende Sendung, was danach kommt und was auf den Nachbarsendern läuft."""
        ch = self.current
        left, now = 60, time.time()
        cur, nxt = now_next(ch)
        out = [*fade(470, 1080, [(0, 0), (0.5, 0.72), (1, 0.95)]), *self.corner("Pause" if self.state["pause"] else "LIVE")]
        wide, drawn = self.logo(0, ch, left, 742, BIG)
        out += drawn
        x, right = left + wide + 44, 1400
        note = ink("4B5EFF", self.error) if self.error else ink(ACCENT, self.note) if self.note else ""
        over = joined([ink(WHITE, f"{self.index + 1}   {fit(ch['name'], 30, 600)}"), *tags(cur)])
        out.append(bold(x, 768, 1, 30, over))
        if cur:
            done = max(0.0, min(1.0, (now - cur["start"]) / max(1, cur["stop"] - cur["start"])))
            out.append(bold(x, 838, 1, 62, clean(fit(cur["title"], 62, right - x))))
            out += [line(x, 888, 1, 31, hhmm(cur["start"])), line(right, 888, 3, 31, hhmm(cur["stop"]))]
            x0, x1 = x + 96, right - 96
            out += [frame(x0, 872, x1, 880, "FFFFFF", "B0", 0, 4), frame(x0, 872, x0 + max(8, (x1 - x0) * done), 880, ACCENT, "00", 0, 4)]
            out.append(line(x, 934, 1, 31, note or ink("548FFF", remaining(cur["stop"] - now))))
        else:
            out.append(bold(x, 838, 1, 62, clean(fit(ch["name"], 62, right - x))))
            out.append(line(x, 888, 1, 31, note or ink(MUTED, self.song() or "  ·  ".join(dict.fromkeys(filter(None, (ch.get("group"), ch.get("badge"))))))))
        if nxt:
            shown = self.picture(1, nxt, 1860, 722, CARD, "karte")
            edge = 1860 - CARD[0]
            out.append(bold(edge, 708, 1, 27, ink(MUTED, f"Danach um {hhmm(nxt['start'])}")))
            for i, words in enumerate(textwrap.wrap(nxt["title"], 25, max_lines=2, placeholder=" …")):
                out.append(bold(edge, (960 if shown else 746) + 34 * i, 1, 29, clean(words)))
        if len(self.channels) > 2:
            for slot, step, y, arrow in ((2, 1, 680, "▲"), (3, -1, 950, "▼")):
                other = self.channels[(self.index + step) % len(self.channels)]
                show, _ = now_next(other)
                w, drawn = self.logo(slot, other, left + 40, y, SMALL)
                out += [*drawn, line(left, y + 32, 1, 26, arrow, ACCENT), line(left + 56 + w, y + 32, 1, 28, clean(fit(show["title"] if show else other["name"], 28, 600)), "D8DDE0")]
        if self.by_remote:
            out.append(keys(("▲ ▼", "Sender"), ("OK", "Programm"), ("Play", "Pause"), ("Zurück", "Beenden")))
        else:
            out.append(keys(("▲ ▼", "Sender"), ("Y", "Programm"), ("A", "Pause"), ("X", "Ton"), ("L2 R2", "Lautstärke"), ("B", "Beenden")))
        return "\n".join(out)

    def panel(self) -> str:
        """Programmübersicht über dem laufenden Bild, aufgebaut wie die auf der Startseite. Oben bleibt das Bild frei."""
        left, right, names, top = 60, 1860, 290, 500
        grid = left + names
        scale = (right - grid) / SPAN_S
        now = time.time()
        at, show = self.chosen()
        start = now - 600 - (now - 600) % SLOT_S
        if at >= start + SPAN_S - SLOT_S:
            start = at - at % SLOT_S - SLOT_S
        end = start + SPAN_S
        first = max(0, min(self.cursor - GUIDE_MIDDLE, len(self.channels) - GUIDE_ROWS))
        shown = self.channels[first : first + GUIDE_ROWS]
        bottom = top + ROW * (len(shown) - 1) + TALL
        place = lambda t: grid + (max(start, min(end, t)) - start) * scale
        out = [*fade(190, 1080, [(0, 0), (0.33, 0.86), (0.5, 0.93), (1, 0.97)]), *self.corner(f"Du schaust {shorten(self.current['name'], 30)}")]
        for i in range(SPAN_S // SLOT_S):
            t = start + i * SLOT_S
            # Neben der Uhrzeit wäre kein Platz.
            if abs(t + 300 - now) > 660:
                out.append(bold(place(t) + 4, top - 12, 1, 26, ink(MUTED, hhmm(int(t)))))
        y, slot, chosen = top, 1, []
        for i, ch in enumerate(shown):
            idx = first + i
            big = idx == self.cursor
            shows = [p for p in ch.get("programme") or [] if p["stop"] > start and p["start"] < end]
            if big:
                wide, drawn = self.logo(0, ch, left, y + 28, CHOSEN)
                out += [*drawn, bold(left, y + 158, 1, 25, clean(fit(ch["name"], 25, names - 10)))]
                chosen = self.chosen_row(shows, show, at, y + 6, y + TALL - 8, place, start, end, now)
            else:
                wide, drawn = self.logo(slot, ch, left, y + 7, SMALL)
                slot += 1
                out += [*drawn, bold(left + wide + 14, y + 37, 1, 26, clean(fit(ch["name"], 26, names - wide - 26)), ACCENT if idx == self.index else "D2CCC7")]
                for p in shows:
                    x0, x1 = place(p["start"]), place(p["stop"]) - 6
                    if x1 - x0 < 6:
                        continue
                    live = p["start"] <= now < p["stop"]
                    out.append(frame(x0, y + 3, x1, y + ROW - 3, "FFFFFF", "D6" if live else "E6"))
                    out.append(box(x0, y + 5, x0 + 5, y + ROW - 5, GENRES.get(p.get("genre") or "", ("", "8A8A8A"))[1], "00"))
                    rating = tags({"rating": p.get("rating")}) if x1 - x0 > 320 else []
                    out.append(line(x0 + 18, y + 37, 1, 27, clean(fit(p["title"], 27, x1 - x0 - 30 - (90 if rating else 0)))))
                    if rating:
                        out.append(bold(x1 - 12, y + 37, 3, 25, rating[0]))
            y += TALL if big else ROW
        if start <= now < end:
            x = place(now)
            out += [box(x - 1, top - 6, x + 2, bottom, ACCENT, "00"), frame(x - 44, top - 42, x + 44, top - 8, ACCENT, "00", 0, 17), f"{{\\an5\\pos({x:.0f},{top - 25})\\fn{FONT}\\fs30\\b1\\bord0\\shad0\\1c&H000814&}}{hhmm(int(now))}"]
        out += chosen
        out.append(keys(("OK", "Umschalten"), ("▲ ▼", "Sender"), ("◀ ▶", "Zeit"), ("Zurück", "Schließen")) if self.by_remote else keys(("A", "Umschalten"), ("◀ ▶", "Zeit"), ("L2 R2", "Blättern"), ("B", "Schließen")))
        return "\n".join(out)

    def chosen_row(self, shows: list[dict], show: dict | None, at: float, y0: float, y1: float, place, start: float, end: float, now: float) -> list[str]:
        """Die große Zeile mit Bildern. Die gewählte Sendung liegt über ihren Nachbarn und hat immer genug Platz für ihren Text."""
        begin = show["start"] if show else at - at % SLOT_S
        x0, x1 = place(begin), place(show["stop"] if show else begin + SLOT_S) - 6
        x1 = max(x1, x0 + WIDE)
        if x1 > place(end):
            x0, x1 = max(place(start), min(x0, place(end) - WIDE)), place(end)
        out = []
        for n, p in enumerate(shows):
            a, b = place(p["start"]), place(p["stop"]) - 6
            if p is show or b - a < 6:
                continue
            # Was die gewählte verdeckt, fällt weg.
            a, b = (a, min(b, x0 - 6)) if a < x0 else (max(a, x1 + 6), b)
            if b - a < 30:
                continue
            out.append(frame(a, y0, b, y1, "2A2526", "18", 0, 16))
            wide = self.picture(20 + n, p, b, y0 + 1, STILL, "zeile") if b - a >= STILL[0] + 130 else 0
            words = fit(p["title"], 28, b - a - 36 - wide * 0.72)
            if words:
                out += [bold(a + 20, y1 - 48, 1, 28, ink("B4B0AE", words)), line(a + 20, y1 - 16, 1, 25, joined([ink(MUTED, hhmm(p["start"])), *(tags({"rating": p.get("rating")}) if b - a > 240 else [])]))]
        out.append(frame(x0, y0, x1, y1, "1E1A1B", "00", 4, 16))
        wide = self.picture(19, show, x1 - 1, y0 + 1, STILL, "zeile")
        space = x1 - x0 - 44 - wide * 0.8
        title = show["title"] if show else "Kein Programm gemeldet"
        size = next((n for n in (38, 34, 30) if width(title, n) <= space), 30)
        out.append(bold(x0 + 22, y0 + 46, 1, size, clean(fit(title, size, space))))
        if show:
            live = show["start"] <= now < show["stop"]
            out.append(line(x0 + 22, y0 + 81, 1, 27, joined([ink(WHITE, f"{hhmm(show['start'])} – {hhmm(show['stop'])}"), *tags(show), ink("548FFF", remaining(show["stop"] - now)) if live and space > 560 else ""])))
            for i, words in enumerate(textwrap.wrap(show.get("desc") or "", max(20, int(space / 11.6)), max_lines=2, placeholder=" …")):
                out.append(line(x0 + 22, y0 + 114 + 29 * i, 1, 25, clean(words), "D0CCCA"))
        return out

    def save(self):
        if not self.job.get("result") or not self.channels:
            return
        path = self.job["result"]
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path + ".neu", "w", encoding="utf-8") as f:
            json.dump({"channel": self.current["id"], "at": int(time.time()), "failed": sorted(self.failed), "worked": sorted(self.worked)}, f)
        os.replace(path + ".neu", path)


def command(job: dict) -> list[str]:
    ch = job["channels"][max(0, min(int(job.get("index", 0)), len(job["channels"]) - 1))]
    headers = ch.get("headers") or {}
    return [
        *(job.get("player") or ["flatpak", "run", "--user", APP]),
        "--no-config",
        "--fs",
        "--no-osc",
        "--osd-level=0",
        "--no-input-default-bindings",
        # Erst wenn der Sender da ist; bis dahin steht das Ladebild.
        "--force-window=yes",
        # Bei kaputtem Stream offen bleiben, damit man direkt weiterschalten kann.
        "--idle=yes",
        "--vo=gpu-next",
        "--gpu-api=vulkan",
        "--hwdec=auto-safe",
        "--target-colorspace-hint=auto",
        "--audio-channels=auto-safe",
        # Live-TV: kleinerer Puffer für schnelles Umschalten.
        "--cache=yes",
        "--demuxer-max-bytes=150MiB",
        "--demuxer-readahead-secs=20",
        "--force-seekable=no",
        "--alang=de,deu,ger,en,eng",
        *([f"--user-agent={headers['user-agent']}"] if headers.get("user-agent") else []),
        *([f"--referrer={headers['referrer']}"] if headers.get("referrer") else []),
        f"--title={ch['name']}",
        f"--input-ipc-server={SOCKET}",
        *job.get("options", []),
        "--",
        ch["url"],
    ]


def main():
    with open(sys.argv[1], encoding="utf-8") as f:
        job = json.load(f)
    if not job.get("channels"):
        return
    os.makedirs(os.path.dirname(SOCKET), exist_ok=True)
    if os.path.exists(SOCKET):
        os.remove(SOCKET)
    process = subprocess.Popen(command(job))
    player, pads, awake, remote = LivePlayer(job, process), Pads(), Awake(), Inbox()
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
                        player.do(action)
            for action in pads.repeat():
                player.do(action)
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
