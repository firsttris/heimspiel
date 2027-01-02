"""Die Fernbedienung des Fernsehers über HDMI-CEC.

SteamOS macht aus ihren Tasten eine Tastatur, doch in Steams Oberfläche kommt davon nichts an. Heimspiel liest sie deshalb selbst.
Die Tasten gehen an den Player oder Browser, der gerade läuft und dafür ein Postfach aufmacht, sonst an die Oberfläche.
"""
import fcntl
import glob
import os
import select
import socket
import struct
import time

EVENT = struct.Struct("qqHHi")
KEY = 1
EVIOCGRAB = 0x40044590
# Play und Pause sind am Fernseher eine Taste, die abwechselnd beides schickt.
KEYS = {103: "hoch", 108: "runter", 105: "links", 106: "rechts", 28: "ok", 1: "zurück", 200: "play", 201: "play", 164: "play", 207: "play", 119: "play"}
REPEATS = {"hoch", "runter", "links", "rechts"}
# Auch ein kurzer Druck dauert über CEC bis zu 0,35 Sekunden.
FIRST_S, NEXT_S = 0.55, 0.13
# Falls das Loslassen verloren geht.
LOST_S = 6.0
SCAN_S = 2.0
POST = f"/run/user/{os.getuid()}/heimspiel-fernbedienung"


def find() -> str | None:
    # Nur im Game Mode: Am Desktop gehören die Tasten dem Desktop.
    if not os.path.exists(f"/run/user/{os.getuid()}/gamescope-0"):
        return None
    for path in glob.glob("/sys/class/input/event*/device/name"):
        try:
            with open(path) as file:
                if file.read().startswith("cecd "):
                    return "/dev/input/" + path.split("/")[4]
        except OSError:
            pass
    return None


class Inbox:
    """Das Postfach des Programms, das gerade im Vordergrund läuft."""

    def __init__(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM | socket.SOCK_NONBLOCK)
        try:
            os.remove(POST)
        except FileNotFoundError:
            pass
        self.sock.bind(POST)

    def fileno(self) -> int:
        return self.sock.fileno()

    def read(self) -> list[str]:
        keys = []
        while True:
            try:
                keys.append(self.sock.recv(64).decode())
            except BlockingIOError:
                return keys

    def close(self) -> None:
        self.sock.close()


def post(key: str) -> bool:
    """Ob jemand die Taste angenommen hat."""
    with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM | socket.SOCK_NONBLOCK) as sock:
        try:
            sock.sendto(key.encode(), POST)
            return True
        except BlockingIOError:
            return True
        except OSError:
            return False


class Awake:
    """Steam zählt Eingaben, um zu wissen, ob noch jemand da ist; unsere Tasten zählen nicht mit.

    Eine Taste ohne Bedeutung (F24) beendet den Bildschirmschoner und hält ihn fern, solange man drückt.
    """

    F24 = 194

    def __init__(self):
        try:
            self.fd = os.open("/dev/uinput", os.O_WRONLY | os.O_NONBLOCK)
        except OSError:
            self.fd = None  # ohne Recht darauf geht alles andere trotzdem
            return
        fcntl.ioctl(self.fd, 0x40045564, KEY)  # UI_SET_EVBIT
        fcntl.ioctl(self.fd, 0x40045565, self.F24)  # UI_SET_KEYBIT
        fcntl.ioctl(self.fd, 0x405C5503, struct.pack("HHHH80sI", 3, 0x1209, 0x4854, 1, b"Heimspiel wach", 0))  # UI_DEV_SETUP
        fcntl.ioctl(self.fd, 0x5501)  # UI_DEV_CREATE

    def tap(self) -> None:
        if self.fd is not None:
            for value in (1, 0):
                os.write(self.fd, EVENT.pack(0, 0, KEY, self.F24, value) + EVENT.pack(0, 0, 0, 0, 0))

    def close(self) -> None:
        if self.fd is not None:
            os.close(self.fd)


def listen(fd: int, tell) -> None:
    """Meldet Tasten, bis das Gerät verschwindet (OSError)."""
    held, since, due = None, 0.0, 0.0
    while True:
        wait = max(0.0, due - time.monotonic()) if held else 5
        if select.select([fd], [], [], wait)[0]:
            for _, _, kind, code, value in EVENT.iter_unpack(os.read(fd, EVENT.size * 64)):
                key = KEYS.get(code) if kind == KEY else None
                if not key:
                    continue
                if value == 1:
                    tell(key, False)
                    since = time.monotonic()
                    held, due = (key, since + FIRST_S) if key in REPEATS else (None, 0.0)
                elif value == 0 and key == held:
                    held = None
        elif held:
            now = time.monotonic()
            if now - since > LOST_S:
                held = None
            else:
                tell(held, True)
                due = now + NEXT_S


def run(show) -> None:
    """Läuft für immer. `show(taste, wiederholt)` bekommt, was kein Programm angenommen hat."""
    while True:
        path = find()
        if path:
            try:
                fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK)
                awake = Awake()

                def tell(key: str, again: bool) -> None:
                    if not post(key):
                        show(key, again)
                    # Erst danach: Die Oberfläche soll noch sehen, dass der Bildschirmschoner lief.
                    awake.tap()  # noqa: B023 - tell läuft nur in diesem Durchlauf

                try:
                    # Sonst bekämen Browser und Player jede Taste doppelt.
                    fcntl.ioctl(fd, EVIOCGRAB, 1)
                    listen(fd, tell)
                finally:
                    os.close(fd)
                    awake.close()
            except OSError:
                pass  # Fernseher aus, neu angemeldet, oder noch ohne Leserecht
        time.sleep(SCAN_S)
