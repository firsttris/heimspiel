from formen import *

PRINTS = [("logo", "y", (0.08, 0.0), 1.24, 0.213, 1), ("power", "z", (1.32, 0.661), 0.055, 0.055, 1), ("eject", "z", (1.32, 0.365), 0.085, 0.085, 1)]

# Die Schublade: drei Rippen breit zwischen den beiden Fugen im Laufwerk
def front(p):
    return both(slab(p[0], -0.262, 1.012), slab(p[1], 0.452, 0.625))
def tongue(p):
    return both(slab(p[0], -0.23, 0.98), slab(p[1], 0.50, 0.545))
MOVE = {"slide": 1.24, "split": ("shell",), "whole": ("tray",),
        "lid": lambda p: both(front(p), 0.80 - p[2]), "bay": lambda p: both(both(slab(p[0], -0.27, 1.02), slab(p[1], 0.447, 0.630)), -0.55 - p[2])}

def parts():
    black = "#29292d"
    FIN, PITCH, LOW = 0.047, 0.0868, 0.298
    fin = lambda i: LOW + i * PITCH                  # Unterkante der i-ten Rippe, 5 ist der Deckel
    def shell(p):
        x, y, z = p
        core = both(rect(x, z + 0.03, 1.43, 0.86, 0.01), slab(y, LOW + 0.01, 0.76))
        i = np.clip(np.floor((y - LOW + (PITCH - FIN) / 2) / PITCH), 0, 5)
        plan = rect(x, z, 1.505, 0.91, 0.012)
        d = np.minimum(core, both(plan, np.abs(y - LOW - i * PITCH - FIN / 2) - FIN / 2, 0.006))
        # Laufwerk: Fugen an beiden Enden, Schächte für Speicherkarten und Controller
        for a, b, at in ((2, 3, 1.02), (2, 3, -0.27)):
            d = cut(d, both(both(np.abs(x - at) - 0.006, 0.80 - z), slab(y, fin(a) - 0.02, fin(b) + FIN + 0.02)), 0.002)
        for x0, x1 in ((-1.36, -0.93), (-0.80, -0.37)):
            d = cut(d, both(both(slab(x, x0, x1), 0.80 - z), slab(y, fin(3) - 0.012, fin(4) - 0.006)), 0.004)
            d = cut(d, both(both(slab(x, x0, x1), 0.80 - z), slab(y, fin(1) - 0.022, fin(2) - 0.008)), 0.004)
        for a, b in ((4, 4), (0, 1)):
            d = cut(d, both(both(slab(x, 1.215, 1.425), 0.78 - z), slab(y, fin(a) - 0.03, fin(b) + FIN + 0.012)), 0.003)
        return d
    def lower(p):
        x, y, z = p
        d = both(rect(x + 0.19, z + 0.055, 1.27, 0.80, 0.015), slab(y, 0.02, 0.32), 0.008)
        v = np.abs(np.mod(y - 0.055, 0.050) - 0.025) - 0.017
        u = np.abs(np.mod(x, 0.115) - 0.0575) - 0.0515
        d = cut(d, both(both(np.maximum(u, v), rect(x - 0.10, y - 0.155, 0.86, 0.1, 0.0)), 0.69 - z), 0.003)
        d = cut(d, both(rect(x + 1.19, y - 0.155, 0.222, 0.115, 0.01), 0.738 - z), 0.003)
        # Rückseite: Lüfter und Buchsen
        d = cut(d, both(both(np.abs(np.mod(x, 0.05) - 0.025) - 0.013, rect(x + 0.6, y - 0.17, 0.5, 0.1, 0.02)), z + 0.80), 0.003)
        return cut(d, both(rect(x - 0.55, y - 0.17, 0.4, 0.08, 0.02), z + 0.80), 0.004)
    def tail(p):
        """Hinten schließt der Aufbau glatt ab."""
        x, y, z = p
        return both(both(np.abs(x) - 1.42, slab(y, LOW, 0.75)), slab(z, -0.905, -0.5), 0.01)
    def cards(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for x0, x1 in ((-1.352, -0.938), (-0.792, -0.378)):
            d = np.minimum(d, both(both(slab(x, x0, x1), slab(z, 0.7, 0.875)), slab(y, fin(3) - 0.006, fin(4) - 0.012), 0.005))
            e = both(both(slab(x, x0, x1), slab(z, 0.7, 0.88)), slab(y, fin(1) - 0.016, fin(2) - 0.014), 0.006)
            for i in range(9):
                at = x0 + 0.045 + i * 0.0385 + (i // 3) * 0.008
                e = cut(e, both(hyp(x - at, y - (fin(1) + fin(2) - 0.03) / 2) - 0.0125, 0.82 - z), 0.002)
            d = np.minimum(d, e)
        return d
    def keys(p):
        return np.minimum(both(both(slab(p[0], 1.222, 1.418), slab(p[2], 0.7, 0.915), 0.008), slab(p[1], fin(4) - 0.022, fin(4) + FIN + 0.008), 0.008), both(both(slab(p[0], 1.222, 1.418), slab(p[2], 0.7, 0.915), 0.008), slab(p[1], fin(0) - 0.004, fin(1) + FIN + 0.004), 0.008))
    def sockets(p):
        x, y, z = p
        d = both(rect(x + 1.19, y - 0.155, 0.218, 0.111, 0.008), slab(z, 0.70, 0.742), 0.003)
        for cx, w, h in ((-1.30, 0.062, 0.028), (-1.14, 0.062, 0.028), (-1.02, 0.026, 0.020)):
            d = cut(d, both(rect(x - cx, y - 0.14, w, h, 0.004), 0.71 - z), 0.002)
        return d
    def holes(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for cx, w, h in ((-1.30, 0.075, 0.036), (-1.14, 0.075, 0.036), (-1.02, 0.036, 0.028)):
            q = rect(x - cx, y - 0.14, w, h, 0.004)
            d = np.minimum(d, both(q, slab(z, 0.68, 0.716)))
            if w > 0.05:
                d = np.minimum(d, both(rect(x - cx, y - 0.132, 0.045, 0.008), slab(z, 0.70, 0.736), 0.002))
        return d
    def feet(p):
        x, y, z = p
        return both(rect(np.abs(x + 0.19) - 1.1, np.abs(z + 0.05) - 0.62, 0.09, 0.05, 0.05), slab(y, 0, 0.04), 0.008)
    return [("tray", drawer((-0.225, 0.975), (0.505, 0.540), (-0.42, 0.82), (0.375, 0.20)), "#1c1c1f", 0.4, 0), ("shell", shell, black, 0.42, 1), ("lower", lower, "#242428", 0.5, 1), ("tail", tail, black, 0.45, 1), ("cards", cards, "#1b1b1e", 0.35, 0),
            ("keys", keys, "#202024", 0.28, 0), ("sockets", sockets, "#26379c", 0.4, 0), ("holes", holes, "#08080a", 0.5, 0), ("feet", feet, "#0c0c0d", 0.8, 0)]
