"""Hält das Fenster eines Emulators unsichtbar, bis sein Spiel bereit ist, und bestätigt seine Rückfrage nach Controllern.

Gamescope übergeht ganz durchsichtige Fenster; so lange bleibt der Ladebildschirm stehen.
"""
import ctypes as c
import sys
import time

OPACITY = b"_NET_WM_WINDOW_OPACITY"
# Lichii fragt vor jedem Spiel zu mehreren nach, auch wenn alle Controller längst zugeordnet sind.
QUESTION = "Controller Applet"
RETURN = 0xFF0D


class Key(c.Structure):
    _fields_ = [("type", c.c_int), ("serial", c.c_ulong), ("sent", c.c_int), ("display", c.c_void_p), ("window", c.c_ulong), ("root", c.c_ulong),
                ("child", c.c_ulong), ("time", c.c_ulong), ("x", c.c_int), ("y", c.c_int), ("x_root", c.c_int), ("y_root", c.c_int),
                ("state", c.c_uint), ("keycode", c.c_uint), ("same_screen", c.c_int), ("rest", c.c_long * 24)]


def hide(name, ready, limit=20.0, log=lambda x: print(x, flush=True)):
    """Verdeckt neue Fenster der Klasse `name`, bis `ready(titel)` gilt oder `limit` Sekunden um sind."""
    x = c.CDLL("libX11.so.6")
    x.XOpenDisplay.restype = c.c_void_p
    x.XInternAtom.restype = c.c_ulong
    x.XDefaultRootWindow.restype = x.XCreateSimpleWindow.restype = c.c_ulong
    for f, args in {
        "XInternAtom": [c.c_void_p, c.c_char_p, c.c_int], "XDefaultRootWindow": [c.c_void_p],
        "XQueryTree": [c.c_void_p, c.c_ulong, c.c_void_p, c.c_void_p, c.c_void_p, c.c_void_p],
        "XChangeProperty": [c.c_void_p, c.c_ulong, c.c_ulong, c.c_ulong, c.c_int, c.c_int, c.c_void_p, c.c_int],
        "XDeleteProperty": [c.c_void_p, c.c_ulong, c.c_ulong], "XFree": [c.c_void_p],
        "XGetWindowProperty": [c.c_void_p, c.c_ulong, c.c_ulong, c.c_long, c.c_long, c.c_int, c.c_ulong] + [c.c_void_p] * 5,
        "XCreateSimpleWindow": [c.c_void_p, c.c_ulong, c.c_int, c.c_int, c.c_uint, c.c_uint, c.c_uint, c.c_ulong, c.c_ulong],
        "XMapWindow": [c.c_void_p, c.c_ulong], "XDestroyWindow": [c.c_void_p, c.c_ulong],
        "XKeysymToKeycode": [c.c_void_p, c.c_ulong], "XSendEvent": [c.c_void_p, c.c_ulong, c.c_int, c.c_long, c.c_void_p],
        "XSync": [c.c_void_p, c.c_int], "XCloseDisplay": [c.c_void_p],
    }.items():
        getattr(x, f).argtypes = args
    handler = c.CFUNCTYPE(c.c_int, c.c_void_p, c.c_void_p)(lambda *_: 0)  # Fenster verschwinden zwischendurch
    x.XSetErrorHandler(handler)
    d = x.XOpenDisplay(None)
    if not d:
        return
    atom = lambda n: x.XInternAtom(d, n, 0)
    opacity, cardinal, title, klass = atom(OPACITY), atom(b"CARDINAL"), atom(b"_NET_WM_NAME"), atom(b"WM_CLASS")
    root = x.XDefaultRootWindow(d)

    def text(window, prop):
        kind, form, count, rest, data = c.c_ulong(), c.c_int(), c.c_ulong(), c.c_ulong(), c.c_void_p()
        if x.XGetWindowProperty(d, window, prop, 0, 256, 0, 0, *map(c.byref, (kind, form, count, rest, data))) or not data:
            return ""
        raw = c.string_at(data, count.value)
        x.XFree(data)
        return raw.decode("utf-8", "replace")

    def windows():
        r, p, kids, n = c.c_ulong(), c.c_ulong(), c.POINTER(c.c_ulong)(), c.c_uint()
        if not x.XQueryTree(d, root, *map(c.byref, (r, p, kids, n))) or not kids:
            return []
        found = kids[: n.value]
        x.XFree(kids)
        return found

    def conceal(w):
        x.XChangeProperty(d, w, opacity, cardinal, 32, 0, c.byref(c.c_ulong(0)), 1)
        x.XSync(d, 0)

    def reveal(found):
        for w in found:
            x.XDeleteProperty(d, w, opacity)
        # Das allein bemerkt Gamescope nicht; erst ein neues Fenster lässt es neu wählen, was vorne ist.
        nudge = x.XCreateSimpleWindow(d, root, 0, 0, 1, 1, 0, 0, 0)
        x.XMapWindow(d, nudge)
        x.XSync(d, 0)
        time.sleep(0.1)
        x.XDestroyWindow(d, nudge)
        x.XSync(d, 0)

    def confirm(w):
        """Drückt Enter; bleibt das Fenster, passt etwas nicht und der Mensch ist gefragt."""
        conceal(w)
        for _ in range(8):
            time.sleep(0.15)
            for kind, mask in ((2, 1), (3, 2)):
                key = Key(type=kind, display=d, window=w, root=root, same_screen=1, keycode=x.XKeysymToKeycode(d, RETURN))
                x.XSendEvent(d, w, 1, mask, c.byref(key))
            x.XSync(d, 0)
            time.sleep(0.1)
            if w not in windows() or text(w, title) != QUESTION:
                return log("Controller bestätigt")
        log("Controller nicht bestätigt")
        reveal([w])

    before, hidden = set(windows()), set()
    begin = time.monotonic()
    try:
        while time.monotonic() - begin < limit:
            for w in windows():
                if w not in before and w not in hidden and name.lower() in text(w, klass).lower():
                    conceal(w)
                    hidden.add(w)
                    log(f"verdeckt nach {time.monotonic() - begin:.2f} s")
            if any(ready(text(w, title)) for w in hidden):
                break
            time.sleep(0.01)
    finally:
        reveal(hidden)
        log(f"gezeigt nach {time.monotonic() - begin:.2f} s")
    asked = set()
    while True:
        time.sleep(0.04)
        now = {w for w in windows() if w not in hidden}
        for w in now - asked:
            if text(w, title) == QUESTION:
                asked.add(w)
                confirm(w)
        # Ein Fenster wird oft erst angelegt und später wieder gezeigt; dann gilt es als neue Frage.
        asked = {w for w in asked if text(w, title) == QUESTION}


if __name__ == "__main__":
    hide(sys.argv[1], lambda t: t.count(" | ") >= 2)
