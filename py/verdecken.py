"""Hält das Fenster eines Emulators unsichtbar, bis sein Spiel bereit ist.

Gamescope übergeht ganz durchsichtige Fenster; so lange bleibt der Ladebildschirm stehen.
"""
import ctypes as c
import sys
import time

OPACITY = b"_NET_WM_WINDOW_OPACITY"


def hide(name, ready, limit=20.0, log=print):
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

    before, hidden = set(windows()), set()
    begin = time.monotonic()
    try:
        while time.monotonic() - begin < limit:
            for w in windows():
                if w not in before and w not in hidden and name.lower() in text(w, klass).lower():
                    x.XChangeProperty(d, w, opacity, cardinal, 32, 0, c.byref(c.c_ulong(0)), 1)
                    hidden.add(w)
                    log(f"verdeckt nach {time.monotonic() - begin:.2f} s")
            x.XSync(d, 0)
            if any(ready(text(w, title)) for w in hidden):
                break
            time.sleep(0.01)
    finally:
        for w in hidden:
            x.XDeleteProperty(d, w, opacity)
        # Das allein bemerkt Gamescope nicht; erst ein neues Fenster lässt es neu wählen, was vorne ist.
        nudge = x.XCreateSimpleWindow(d, root, 0, 0, 1, 1, 0, 0, 0)
        x.XMapWindow(d, nudge)
        x.XSync(d, 0)
        time.sleep(0.1)
        x.XDestroyWindow(d, nudge)
        x.XSync(d, 0)
        x.XCloseDisplay(d)
        log(f"gezeigt nach {time.monotonic() - begin:.2f} s")


if __name__ == "__main__":
    hide(sys.argv[1], lambda t: t.count(" | ") >= 2)
