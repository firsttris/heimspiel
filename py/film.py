#!/usr/bin/env python3
"""Spielt einen Film mit mpv und bedient ihn mit dem Controller.

film.py <Auftrag als JSON>: {"url", "title", "start", "languages", "subtitle", "subtitles", "result"}
Nach `result` schreibt es beim Beenden, bei welcher Sekunde der Film stand und welcher Untertitel
wie weit verschoben war; als "start" und "subtitle" geht es das nächste Mal dort weiter.
"""
import fcntl
import glob
import json
import os
import select
import socket
import struct
import subprocess
import sys
import time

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
TRIGGER_ON = 0.5
REPEAT_FIRST_S, REPEAT_S = 0.45, 0.18
SHIFT = {"zurück": -0.1, "vor": 0.1}
SEEK = {"zurück": -10, "vor": 10, "weit zurück": -60, "weit vor": 60}
LANGUAGES = {"de": "Deutsch", "deu": "Deutsch", "ger": "Deutsch", "en": "Englisch", "eng": "Englisch", "fr": "Französisch", "fra": "Französisch", "fre": "Französisch",
             "es": "Spanisch", "spa": "Spanisch", "it": "Italienisch", "ita": "Italienisch", "ja": "Japanisch", "jpn": "Japanisch"}
# Farben für mpvs Einblendungen stehen als Blau-Grün-Rot.
ACCENT, MUTED = "1F6AFF", "C4CCCF"
MENU_ROWS = 8
FORCED = "nur Fremdsprachiges"
STEAM_PAD = (0x28DE, 0x11FF)


def clock(seconds: float) -> str:
    s = max(0, int(seconds))
    return f"{s // 3600}:{s // 60 % 60:02}:{s % 60:02}"


def box(x0: float, y0: float, x1: float, y1: float, color: str, alpha: str) -> str:
    return f"{{\\an7\\pos(0,0)\\bord0\\shad0\\1c&H{color}&\\1a&H{alpha}&\\p1}}m {x0:.0f} {y0:.0f} l {x1:.0f} {y0:.0f} {x1:.0f} {y1:.0f} {x0:.0f} {y1:.0f}{{\\p0}}"


def line(x: float, y: float, align: int, size: int, words: str, color: str = "F4F1EE") -> str:
    return f"{{\\an{align}\\pos({x:.0f},{y})\\fs{size}\\bord1.5\\3c&H000000&\\shad0\\1c&H{color}&}}{words}"


def clean(words: str) -> str:
    return words.replace("\\", "").replace("{", "(").replace("}", ")")


class Pads:
    """Alle Controller, oder nur die von Steam bereitgestellten, falls es sie gibt; sonst zählte jeder Druck doppelt."""

    def __init__(self):
        self.open: dict[str, int] = {}
        self.triggers: dict = {}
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
            os.close(fd)
            self.open.pop(path, None)
        steam = any(is_steam for _, is_steam in found.values())
        for path, (fd, is_steam) in found.items():
            if is_steam or not steam:
                self.open[path] = fd
            else:
                os.close(fd)
                self.open.pop(path, None)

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

    def actions(self, fd: int) -> list[str]:
        out = []
        try:
            data = os.read(fd, EVENT.size * 64)
        except BlockingIOError:
            return out
        except OSError:
            # Controller aus oder Akku leer
            self.open = {p: f for p, f in self.open.items() if f != fd}
            self.triggers = {k: v for k, v in self.triggers.items() if k[0] != fd}
            os.close(fd)
            self.hold(None)
            return out
        for _, _, kind, code, value in EVENT.iter_unpack(data[: len(data) // EVENT.size * EVENT.size]):
            action, down = None, False
            if kind == KEY and code in BUTTONS and value == 1:
                out.append(BUTTONS[code])
            elif kind == ABS and code == HAT_X:
                action, down = "vor" if value > 0 else "zurück", value != 0
            elif kind == ABS and code == HAT_Y:
                action, down = "hoch" if value < 0 else "runter", value != 0
            elif kind == ABS and code in (ABS_Z, ABS_RZ):
                on = self._trigger(fd, code, value)
                if on is None:
                    continue
                action, down = "weit vor" if code == ABS_RZ else "weit zurück", on
            if down:
                out.append(action)
                self.hold(action)
            elif action or (kind == ABS and code in (HAT_X, HAT_Y)):
                self.hold(None)
        return out

    def repeat(self) -> list[str]:
        if self.held and time.monotonic() >= self.next:
            self.next = time.monotonic() + REPEAT_S
            return [self.held]
        return []


class Player:
    def __init__(self, job: dict, process: subprocess.Popen):
        self.job, self.process = job, process
        self.sock: socket.socket | None = None
        self.buffer = b""
        self.state: dict = {"pause": False, "time-pos": job.get("start") or 0, "duration": 0, "track-list": [], "sub-delay": 0}
        self.until = 0.0
        self.note = ""
        self.drawn = ""
        self.menu = False
        self.unsent = job.get("subtitles", [])
        self.missing = len(self.unsent)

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
            for key, action in {"ESC": "quit", "BS": "quit", "ENTER": "cycle pause", "LEFT": "seek -10", "RIGHT": "seek 10", "UP": "seek 60", "DOWN": "seek -60"}.items():
                self.send("keybind", key, action)
            self.show()
            return

    def send(self, *command):
        try:
            self.sock.sendall(json.dumps({"command": command}).encode() + b"\n")
        except OSError:
            pass

    def read(self) -> bool:
        data = self.sock.recv(65536)
        *lines, self.buffer = (self.buffer + data).split(b"\n")
        for line in filter(None, lines):
            event = json.loads(line)
            if event.get("event") == "property-change" and event.get("data") is not None:
                if event["name"] == "pause" and event["data"] != self.state["pause"]:
                    self.show()
                if event["name"] == "track-list" and not any(t.get("selected") for t in event["data"]):
                    # Beim Beenden wählt mpv alles ab; gemerkt werden soll, was zuletzt lief.
                    continue
                self.state[event["name"]] = event["data"]
                if self.unsent and self.state["track-list"]:
                    # Erst jetzt und mit Sprache: Aus einer Webadresse liest mpv sie nicht heraus und zeigte den ersten immer an.
                    for s in self.unsent:
                        self.send("sub-add", s["url"], "auto", FORCED if s.get("forced") else "aus Datei", s["language"])
                    self.unsent = []
                elif self.missing and len([t for t in self.tracks("sub") if t.get("external")]) >= self.missing:
                    self.missing = 0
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
        return "  ·  ".join(filter(None, (name, track.get("title"), FORCED if track.get("forced") else "")))

    def next_audio(self):
        tracks = self.tracks("audio")
        if not tracks:
            return self.show("Ton: keiner vorhanden")
        now = next((i for i, t in enumerate(tracks) if t.get("selected")), -1)
        pick = tracks[(now + 1) % len(tracks)]
        self.send("set_property", "aid", pick["id"])
        self.show(f"Ton: {self.label(pick)}")

    def choose_subtitle(self):
        """Wie mpv es bei Untertiteln im Film selbst tut: der von letztem Mal, sonst einer in unserer Sprache zu fremdem Ton."""
        saved, ours = self.job.get("subtitle"), self.job["languages"]
        audio = next((t.get("lang") for t in self.tracks("audio") if t.get("selected")), None)
        # Zu unserem Ton nur, was fremde Dialoge übersetzt; sonst der ganze Text.
        foreign = bool(audio) and audio not in ours
        fitting = next((t["id"] for t in self.tracks("sub") if t.get("lang") in ours and foreign != bool(t.get("forced") or t.get("title") == FORCED)), None)
        if saved:
            self.send("set_property", "sid", saved["id"])
        elif not self.subtitle() and audio and fitting:
            self.send("set_property", "sid", fitting)

    def subtitle(self) -> dict | None:
        return next((t for t in self.tracks("sub") if t.get("selected")), None)

    def in_menu(self, action: str):
        """Untertitel wählen und verschieben, während der Film weiterläuft."""
        if action in ("hoch", "runter"):
            choices = [None, *self.tracks("sub")]
            now = next((i for i, t in enumerate(choices) if t and t.get("selected")), 0)
            at = max(0, min(len(choices) - 1, now + (1 if action == "runter" else -1)))
            if at != now:
                self.send("set_property", "sid", choices[at]["id"] if choices[at] else "no")
                # Die Verschiebung passte nur zum vorigen.
                self.send("set_property", "sub-delay", 0)
        elif action in SHIFT:
            if self.subtitle():
                self.send("add", "sub-delay", SHIFT[action])
        elif action in ("ende", "text", "pause"):
            self.menu = False
            self.until = 0

    def do(self, action: str):
        if self.menu:
            self.in_menu(action)
        elif action == "pause":
            self.send("cycle", "pause")
        elif action == "ende":
            self.send("quit")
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
            self.show()

    def draw(self):
        if not self.state["pause"] and time.monotonic() >= self.until:
            self.note = ""
        text = self.panel() if self.menu else self.bar() if self.state["pause"] or time.monotonic() < self.until else ""
        if text != self.drawn:
            self.drawn = text
            self.send("osd-overlay", 1, "ass-events" if text else "none", text, 1920, 1080)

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
            line(960, 1050, 2, 26, "A  Pause      ◀ ▶  10 Sek.      L2 R2  1 Min.      L1 R1  Kapitel      X  Ton      Y  Untertitel      B  Beenden", MUTED),
        ])

    def panel(self) -> str:
        """Untertitel-Menü oben rechts: Unten bleibt der Untertitel selbst zu sehen."""
        left, right, top, row = 1240, 1860, 60, 58
        tracks = self.tracks("sub")
        chosen = self.subtitle()
        choices = [None, *tracks]
        at = choices.index(chosen)
        first = max(0, min(at - MENU_ROWS // 2, len(choices) - MENU_ROWS))
        shown = choices[first:first + MENU_ROWS]
        end = top + 100 + row * len(shown)
        delay = round(self.state["sub-delay"], 1)
        out = [box(left, top, right, end + (150 if tracks else 70), "0D0B0B", "28"), line(left + 40, top + 64, 1, 38, "Untertitel")]
        if len(choices) > MENU_ROWS:
            out.append(line(right - 40, top + 62, 3, 26, f"{at + 1} / {len(choices)}", MUTED))
        for i, track in enumerate(shown):
            y = top + 90 + row * i
            if track is chosen:
                out.append(box(left + 20, y, right - 20, y + row - 6, ACCENT, "00"))
            words = self.label(track) if track else "Aus"
            out.append(line(left + 40, y + 40, 1, 30, clean(words if len(words) <= 38 else words[:37] + "…")))
        if tracks:
            moved = "wie im Original" if not delay else f"{abs(delay):.1f} Sek. {'später' if delay > 0 else 'früher'}".replace(".", ",", 1)
            out.append(line(left + 40, end + 56, 1, 30, "Verschieben", "F4F1EE" if chosen else MUTED))
            out.append(line(right - 40, end + 56, 3, 30, f"◀  {moved}  ▶" if chosen else "–", ACCENT if delay and chosen else MUTED))
        out.append(line((left + right) / 2, end + (120 if tracks else 44), 2, 24, "▲ ▼  wählen      ◀ ▶  verschieben      B  Fertig" if tracks else "Keine vorhanden      B  Schließen", MUTED))
        return "\n".join(out)

    def save(self):
        # Ohne Dauer ist der Film nie aufgegangen: Den alten Stand nicht überschreiben.
        if not self.job.get("result") or not self.state["duration"]:
            return
        with open(self.job["result"] + ".neu", "w", encoding="utf-8") as f:
            track = self.subtitle()
            subtitle = {"id": track["id"], "delay": round(self.state["sub-delay"], 1)} if track else None
            json.dump({**(self.job.get("meta") or {}), "position": self.state["time-pos"], "duration": self.state["duration"], "subtitle": subtitle}, f)
        os.replace(self.job["result"] + ".neu", self.job["result"])


def command(job: dict) -> list[str]:
    languages = ",".join(job["languages"])
    subtitle = job.get("subtitle")
    headers = [f"--http-header-fields-append={k}: {v}" for k, v in (job.get("headers") or {}).items()]
    return [
        *(job.get("player") or ["flatpak", "run", "--user", APP]), "--no-config", "--fs", "--no-osc", "--osd-level=0", "--no-input-default-bindings", "--force-window=immediate",
        "--vo=gpu-next", "--gpu-api=vulkan", "--hwdec=auto-safe", "--target-colorspace-hint=auto", "--audio-channels=auto-safe",
        # Ein langsames Netzwerk übersteht so auch Szenen, die mehr brauchen, als gerade ankommt.
        "--cache=yes", "--demuxer-max-bytes=1500MiB", "--demuxer-readahead-secs=300",
        f"--alang={languages}", f"--slang={languages}", "--subs-with-matching-audio=forced", "--subs-fallback=no",
        *([f"--sid={subtitle['id']}", f"--sub-delay={subtitle['delay']}"] if subtitle else []),
        *headers,
        f"--start={job.get('start') or 0}", f"--title={job['title']}", f"--input-ipc-server={SOCKET}", *job.get("options", []), "--", job["url"],
    ]


def main():
    job = json.loads(sys.argv[1])
    job["languages"] = job.get("languages") or ["de", "deu", "ger"]
    os.makedirs(os.path.dirname(SOCKET), exist_ok=True)
    if os.path.exists(SOCKET):
        os.remove(SOCKET)
    process = subprocess.Popen(command(job))
    player, pads = Player(job, process), Pads()
    try:
        player.connect()
        while player.sock and process.poll() is None:
            if time.monotonic() - pads.scanned > RESCAN_S:
                pads.scan()
            ready, _, _ = select.select([player.sock, *pads.open.values()], [], [], 0.1)
            for source in ready:
                if source is player.sock:
                    if not player.read():
                        return
                else:
                    for action in pads.actions(source):
                        player.do(action)
            for action in pads.repeat():
                player.do(action)
            player.draw()
    finally:
        player.save()
        if process.poll() is None:
            process.terminate()
        process.wait(timeout=10)


if __name__ == "__main__":
    main()
