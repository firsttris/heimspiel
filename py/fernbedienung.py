"""Macht aus allen Controllern Tasten für den Browser.

Der Browser könnte Controller selbst lesen, hält aber die von Steam nachgebildeten für ein und dasselbe Gerät: Bei mehreren
hörte er nur auf einen.
"""
import fcntl
import glob
import os
import select
import struct
import time

from cec import Inbox

EVENT = struct.Struct("qqHHi")
KEY, ABS = 1, 3
UP, DOWN, LEFT, RIGHT = 103, 108, 105, 106
# A, B, X, Y, L1, R1, ☰ → Eingabe, Escape, F13 bis F17; die Erweiterung kennt dieselben Tasten (browser/bedienung.js)
BUTTONS = {304: 28, 305: 1, 307: 183, 308: 184, 310: 185, 311: 186, 315: 187}
TRIGGERS = {2: 188, 5: 189}  # L2, R2 → F18, F19
# Von der Fernbedienung des Fernsehers; Play/Pause → F20
REMOTE = {"hoch": UP, "runter": DOWN, "links": LEFT, "rechts": RIGHT, "ok": 28, "zurück": 1, "play": 190}
REPEATS = {UP, DOWN, LEFT, RIGHT, 183}
FIRST_S, NEXT_S = 0.38, 0.13
STICK = 18000
SCAN_S = 1.0


def steam_pads() -> set[str]:
    """Steam bildet jeden Controller als Xbox-Controller nach, schon mit der gewählten Belegung."""
    found = set()
    for path in glob.glob("/sys/class/input/event*"):
        try:
            with open(f"{path}/device/id/vendor") as vendor, open(f"{path}/device/id/product") as product:
                if (vendor.read().strip(), product.read().strip()) == ("28de", "11ff"):
                    found.add("/dev/input/" + os.path.basename(path))
        except OSError:
            pass
    return found


class Keyboard:
    def __init__(self):
        self.fd = os.open("/dev/uinput", os.O_WRONLY | os.O_NONBLOCK)
        fcntl.ioctl(self.fd, 0x40045564, KEY)  # UI_SET_EVBIT
        for code in {UP, DOWN, LEFT, RIGHT, *BUTTONS.values(), *TRIGGERS.values(), *REMOTE.values()}:
            fcntl.ioctl(self.fd, 0x40045565, code)  # UI_SET_KEYBIT
        fcntl.ioctl(self.fd, 0x405C5503, struct.pack("HHHH80sI", 3, 0x1209, 0x4853, 1, b"Heimspiel", 0))  # UI_DEV_SETUP
        fcntl.ioctl(self.fd, 0x5501)  # UI_DEV_CREATE

    def tap(self, code: int) -> None:
        for value in (1, 0):
            os.write(self.fd, EVENT.pack(0, 0, KEY, code, value) + EVENT.pack(0, 0, 0, 0, 0))


class Pad:
    """Ein Controller: welche Tasten er gerade hält und wann sie sich wiederholen."""

    def __init__(self, path: str):
        self.fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK)
        self.held: dict[int, float] = {}
        self.axes: dict[int, int] = {}

    def read(self) -> list[int]:
        """Die neu gedrückten Tasten; OSError, wenn der Controller weg ist."""
        pressed = []
        for _, _, kind, code, value in EVENT.iter_unpack(os.read(self.fd, EVENT.size * 64)):
            if kind == KEY and code in BUTTONS:
                pressed += self.hold(BUTTONS[code], value > 0)
            elif kind == ABS:
                self.axes[code] = value
                if code in TRIGGERS:
                    pressed += self.hold(TRIGGERS[code], value > 120)
                elif code in (0, 1, 16, 17):
                    pressed += self.direct()
        return pressed

    def direct(self) -> list[int]:
        x, y = (self.axes.get(16, 0) * 32767 or self.axes.get(0, 0)), (self.axes.get(17, 0) * 32767 or self.axes.get(1, 0))
        way = None
        if max(abs(x), abs(y)) > STICK:
            way = (LEFT if x < 0 else RIGHT) if abs(x) > abs(y) else (UP if y < 0 else DOWN)
        return [key for code in (UP, DOWN, LEFT, RIGHT) for key in self.hold(code, code == way)]

    def hold(self, code: int, down: bool) -> list[int]:
        if not down:
            self.held.pop(code, None)
        elif code not in self.held:
            self.held[code] = time.monotonic() + FIRST_S
            return [code]
        return []

    def repeats(self, now: float) -> list[int]:
        due = [code for code, at in self.held.items() if code in REPEATS and now >= at]
        for code in due:
            self.held[code] = now + NEXT_S
        return due


def run(alive) -> None:
    """Gibt Tasten weiter, solange alive() gilt."""
    keyboard, remote = Keyboard(), Inbox()
    pads: dict[str, Pad] = {}
    scan = 0.0
    while alive():
        now = time.monotonic()
        if now >= scan:
            scan = now + SCAN_S
            for path in steam_pads() - pads.keys():
                try:
                    pads[path] = Pad(path)
                except OSError:
                    pass  # gleich nach dem Verbinden fehlt noch das Leserecht
        holding = any(pad.held for pad in pads.values())
        ready = select.select([remote, *(pad.fd for pad in pads.values())], [], [], 0.03 if holding else 0.25)[0]
        for key in remote.read():
            keyboard.tap(REMOTE[key])
        for path, pad in list(pads.items()):
            try:
                keys = pad.read() if pad.fd in ready else []
            except OSError:
                os.close(pad.fd)
                del pads[path]
                continue
            for code in keys + pad.repeats(time.monotonic()):
                keyboard.tap(code)
