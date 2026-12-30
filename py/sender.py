#!/usr/bin/env python3
"""Spielt Live-TV mit mpv und bedient es mit dem Controller (Umschalten, Senderliste, EPG-Banner).

sender.py <Pfad zur JSON-Auftragsdatei>: {"index", "channels": [{"id", "name", "url", "group", "badge", "now", "next", "headers"}], "result"}
Schreibt beim Beenden den zuletzt laufenden Sender nach `result`.
"""
import json
import os
import select
import socket
import subprocess
import sys
import time

from film import ACCENT, APP, LANGUAGES, MUTED, Pads, RESCAN_S, SHOW_S, SOCKET, box, clean, line

LIST_ROWS = 10
VOL_STEP = 5
AUTO_SKIP_S = 1.5
MAX_AUTO_SKIPS = 5


def hhmm(ts: int) -> str:
    return time.strftime("%H:%M", time.localtime(ts))


def shorten(words: str, limit: int) -> str:
    return words if len(words) <= limit else words[: limit - 1] + "…"


class LivePlayer:
    def __init__(self, job: dict, process: subprocess.Popen):
        self.job = job
        self.process = process
        self.channels: list[dict] = job["channels"]
        self.index: int = max(0, min(int(job.get("index", 0)), len(self.channels) - 1))
        self.cursor: int = self.index
        self.sock: socket.socket | None = None
        self.buffer = b""
        self.state: dict = {"pause": False, "track-list": [], "volume": 100.0, "idle-active": False}
        self.until = 0.0
        self.note = ""
        self.error = ""
        self.drawn = ""
        self.menu = False
        self.last_dir = 1
        self.skip_count = 0
        self.skip_at = 0.0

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
                self.skip_count = 0
                self.skip_at = 0.0
                if self.note == "Verbinde …":
                    self.note = ""
                self.show()
            elif kind == "end-file":
                if event.get("reason") == "error":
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
        if headers.get("user-agent"):
            self.send("set_property", "user-agent", headers["user-agent"])
        if headers.get("referrer"):
            self.send("set_property", "referrer", headers["referrer"])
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

    def in_menu(self, action: str):
        """Senderliste rechts: hoch/runter wählen, L2/R2 blättern, A umschalten, B/Y schließen."""
        if action in ("hoch", "runter"):
            self.cursor = (self.cursor + (1 if action == "runter" else -1)) % len(self.channels)
        elif action in ("weit zurück", "weit vor"):
            step = -LIST_ROWS if action == "weit zurück" else LIST_ROWS
            self.cursor = max(0, min(len(self.channels) - 1, self.cursor + step))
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
            self.menu = True
        elif action == "weit vor":
            self.send("add", "volume", VOL_STEP)
        elif action == "weit zurück":
            self.send("add", "volume", -VOL_STEP)
        elif action in ("zeigen", "vor", "zurück"):
            self.show()

    def draw(self):
        stay = self.state["pause"] or bool(self.error) or self.state["idle-active"]
        if not stay and time.monotonic() >= self.until:
            self.note = ""
        text = self.panel() if self.menu else self.bar() if stay or time.monotonic() < self.until else ""
        if text != self.drawn:
            self.drawn = text
            self.send("osd-overlay", 1, "ass-events" if text else "none", text, 1920, 1080)

    def bar(self) -> str:
        """Live-Banner unten mit Sender, laufender Sendung, Fortschritt und Tasten."""
        ch = self.current
        left, width = 80, 1760
        now_ts = int(time.time())
        cur = ch.get("now")
        nxt = ch.get("next")
        # Wenn die Sendung während des Schauens abgelaufen ist, nicht mehr als aktuell zeigen.
        if cur and cur.get("stop", 0) <= now_ts:
            cur = None
        if nxt and nxt.get("start", 0) < now_ts and not cur:
            nxt = None

        status_right = self.error or self.note or ("Pause" if self.state["pause"] else f"● LIVE   {time.strftime('%H:%M')}")
        status_color = "4B5EFF" if self.error else ACCENT
        heading = f"{self.index + 1}  ·  {ch['name']}"
        out = [
            box(0, 770, 1920, 1080, "0D0B0B", "45"),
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

        out.append(line(960, 1048, 2, 25, "L1 R1 / ▲ ▼  Sender      Y  Senderliste      A  Pause      X  Ton      L2 R2  Lautstärke      B  Beenden", MUTED))
        return "\n".join(out)

    def panel(self) -> str:
        """Senderliste rechts, während das laufende Programm im Hintergrund weiterläuft."""
        left, right, top, row = 1120, 1860, 50, 74
        total = len(self.channels)
        first = max(0, min(self.cursor - LIST_ROWS // 2, max(0, total - LIST_ROWS)))
        shown = self.channels[first : first + LIST_ROWS]
        end = top + 96 + row * len(shown)
        out = [
            box(left, top, right, end + 78, "0D0B0B", "22"),
            line(left + 36, top + 62, 1, 36, "Sender"),
            line(right - 36, top + 60, 3, 26, f"{self.cursor + 1} / {total}", MUTED),
        ]
        now_ts = int(time.time())
        for i, ch in enumerate(shown):
            idx = first + i
            y = top + 88 + row * i
            if idx == self.cursor:
                out.append(box(left + 18, y, right - 18, y + row - 6, ACCENT, "00"))
            elif idx == self.index:
                out.append(box(left + 18, y, right - 18, y + row - 6, "FFFFFF", "D8"))
            prefix = "▶  " if idx == self.index else f"{idx + 1}.  "
            cur = ch.get("now")
            show_title = cur["title"] if cur and cur.get("stop", 0) > now_ts else ch.get("group", "")
            out.append(line(left + 34, y + 34, 1, 27, clean(shorten(prefix + ch["name"], 34))))
            if show_title:
                sub_color = "140800" if idx == self.cursor else MUTED
                out.append(line(left + 34, y + 60, 1, 20, clean(shorten(show_title, 44)), sub_color))
        out.append(line((left + right) / 2, end + 48, 2, 23, "▲ ▼  wählen      L2 R2  blättern      A  umschalten      B  schließen", MUTED))
        return "\n".join(out)

    def save(self):
        if not self.job.get("result") or not self.channels:
            return
        path = self.job["result"]
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path + ".neu", "w", encoding="utf-8") as f:
            json.dump({"channel": self.current["id"], "at": int(time.time())}, f)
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
        "--force-window=immediate",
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
    player, pads = LivePlayer(job, process), Pads()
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
    finally:
        player.save()
        if process.poll() is None:
            process.terminate()
        process.wait(timeout=10)


if __name__ == "__main__":
    main()
