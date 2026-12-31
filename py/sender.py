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

from film import ACCENT, APP, LANGUAGES, MUTED, SHOW_S, RESCAN_S, SOCKET, Awake, Pads, box, clean, line
from logos import Logos

GUIDE_ROWS = 7
SLOT_S = 1800
# So viel Programm steht nebeneinander, und so weit reicht der Auftrag.
SPAN_S = 4 * SLOT_S
AHEAD_S = 6 * 3600
VOL_STEP = 5
AUTO_SKIP_S = 1.5
MAX_AUTO_SKIPS = 5
# mpvs eigene Kennung, für Sender ohne besondere.
USER_AGENT = "libmpv"
# Kacheln der Senderlogos: im Banner und in der Programmübersicht.
BIG, SMALL = (230, 138), (100, 60)


def hhmm(ts: int) -> str:
    return time.strftime("%H:%M", time.localtime(ts))


def shorten(words: str, limit: int) -> str:
    return words if len(words) <= limit else words[: limit - 1] + "…"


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
        self.state: dict = {"pause": False, "track-list": [], "volume": 100.0, "idle-active": False, "osd-dimensions": {}}
        self.logos = Logos(job["logos"]) if job.get("logos") else None
        # Eingeblendete Logos: Nummer -> (x, y, Datei, Breite, Höhe), gewünscht und gezeigt.
        self.wanted: dict[int, tuple] = {}
        self.shown: dict[int, tuple] = {}
        self.until = 0.0
        self.note = ""
        self.error = ""
        self.drawn = ""
        self.menu = False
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

    def prepare(self):
        """Holt die Logos der Nachbarn, damit sie beim Umschalten und Blättern schon da sind."""
        if not self.logos:
            return
        _, sy = self.screen()
        middle, size, reach = (self.cursor, SMALL, 2 * GUIDE_ROWS) if self.menu else (self.index, BIG, 3)
        for step in range(min(reach, len(self.channels) // 2), 0, -1):
            for at in (middle - step, middle + step):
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
        stay = self.state["pause"] or bool(self.error) or self.state["idle-active"]
        if not stay and time.monotonic() >= self.until:
            self.note = ""
        text = self.panel() if self.menu else self.bar() if stay or time.monotonic() < self.until else ""
        if text != self.drawn:
            self.drawn = text
            self.send("osd-overlay", 1, "ass-events" if text else "none", text, 1920, 1080)
        self.place()

    def bar(self) -> str:
        """Live-Banner unten mit Sender, laufender Sendung, Fortschritt und Tasten."""
        ch = self.current
        left, width = 80, 1760
        now_ts = int(time.time())
        cur, nxt = now_next(ch)

        status_right = self.error or self.note or ("Pause" if self.state["pause"] else f"● LIVE   {time.strftime('%H:%M')}")
        status_color = "4B5EFF" if self.error else ACCENT
        heading = f"{self.index + 1}  ·  {ch['name']}"
        wide, tile = self.logo(0, ch, left, 806, BIG)
        left, width = left + wide + 36, width - wide - 36
        out = [
            box(0, 770, 1920, 1080, "0D0B0B", "45"),
            *tile,
            line(left, 855, 1, 46, clean(shorten(heading, 42))),
            line(left + width, 855, 3, 30, clean(status_right), status_color),
        ]

        if cur:
            span = max(1, cur["stop"] - cur["start"])
            ratio = max(0.0, min(1.0, (now_ts - cur["start"]) / span))
            y = 928
            out.append(line(left, 908, 1, 30, clean(shorten(cur["title"], 60))))
            out.append(line(left + width, 908, 3, 28, f"{hhmm(cur['start'])} – {hhmm(cur['stop'])}", MUTED))
            out.append(box(left, y, left + width, y + 8, "FFFFFF", "B0"))
            out.append(box(left, y, left + width * ratio, y + 8, ACCENT, "00"))
            if nxt:
                out.append(line(left, 985, 1, 26, clean(f"Danach:  {shorten(nxt['title'], 56)}  ({hhmm(nxt['start'])})"), MUTED))
        else:
            sub = "  ·  ".join(filter(None, (ch.get("group"), ch.get("badge"))))
            out.append(line(left, 920, 1, 28, clean(sub), MUTED))

        out.append(line(960, 1048, 2, 25, "L1 R1 / ▲ ▼  Sender      Y  Programm      A  Pause      X  Ton      L2 R2  Lautstärke      B  Beenden", MUTED))
        return "\n".join(out)

    def panel(self) -> str:
        """Programmübersicht über dem laufenden Bild, aufgebaut wie die auf der Startseite."""
        left, right, names, top, row = 70, 1850, 390, 468, 74
        grid = left + names
        scale = (right - grid) / SPAN_S
        now = time.time()
        at, show = self.chosen()
        start = now - now % SLOT_S
        if at >= start + SPAN_S - SLOT_S:
            start = at - at % SLOT_S - SLOT_S
        end = start + SPAN_S
        first = max(0, min(self.cursor - GUIDE_ROWS // 2 + 1, len(self.channels) - GUIDE_ROWS))
        here = self.channels[self.cursor]
        out = [
            box(0, 190, 1920, 1080, "0D0B0B", "14"),
            line(left, 272, 1, 54, clean(shorten(show["title"] if show else here["name"], 60))),
            line(right, 272, 3, 30, f"{self.cursor + 1} / {len(self.channels)}", MUTED),
            line(left, 320, 1, 33, clean("  ·  ".join(filter(None, (here["name"], f"{hhmm(show['start'])} – {hhmm(show['stop'])}" if show else "Kein Programm gemeldet")))), ACCENT),
        ]
        for i, words in enumerate(textwrap.wrap((show or {}).get("desc", ""), 105)[:2]):
            out.append(line(left, 364 + 38 * i, 1, 31, clean(words), MUTED))
        for i in range(SPAN_S // SLOT_S):
            out.append(line(grid + i * SLOT_S * scale + 10, top - 12, 1, 27, hhmm(int(start + i * SLOT_S)), MUTED))
        for i, ch in enumerate(self.channels[first : first + GUIDE_ROWS]):
            idx, y = first + i, top + row * i
            wide, tile = self.logo(1 + i, ch, left, y + 7, SMALL)
            out += tile
            out.append(line(left + wide + 16, y + 48, 1, 31, clean(("▶ " if idx == self.index else "") + shorten(ch["name"], 18)), "F4F1EE" if idx in (self.cursor, self.index) else MUTED))
            shows = [p for p in ch.get("programme") or [] if p["stop"] > start and p["start"] < end]
            if idx == self.cursor and not show:
                x = grid + (at - at % SLOT_S - start) * scale
                out.append(box(max(grid, x), y + 3, min(right, x + SLOT_S * scale) - 5, y + row - 3, ACCENT, "00"))
            for p in shows:
                x0, x1 = grid + max(0, p["start"] - start) * scale, grid + min(SPAN_S, p["stop"] - start) * scale - 5
                on = idx == self.cursor and p is show
                out.append(box(x0, y + 3, x1, y + row - 3, ACCENT if on else "FFFFFF", "00" if on else "D8" if p["start"] <= now else "E8"))
                room = int((x1 - x0 - 24) / 15)
                if room > 3:
                    out.append(line(x0 + 12, y + 48, 1, 31, clean(shorten(p["title"], room))))
        if start <= now:
            x = grid + (now - start) * scale
            out.append(box(x, top - 6, x + 3, top + row * min(GUIDE_ROWS, len(self.channels)), ACCENT, "00"))
        out.append(line(960, 1050, 2, 29, "▲ ▼  Sender      ◀ ▶  Zeit      L2 R2  blättern      A  umschalten      B  schließen", MUTED))
        return "\n".join(out)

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
    player, pads, awake = LivePlayer(job, process), Pads(), Awake()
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
