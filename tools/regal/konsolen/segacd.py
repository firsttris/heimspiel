from formen import *
from _md2 import md2

BOUNDS, FACES = ((-1.85, 1.85), (-0.05, 0.95), (-1.2, 1.25)), 20000
C, UP = -0.62, 0.22
PRINTS = [("logo", "y", (1.05, -0.72), 0.58, 0.11, 0, {"color": "#d5d6da"}), ("disc", "y", (0.72, 0.15), 0.16, 0.05, 0, {"text": "DISC", "color": "#8f9095"}),
          ("access", "z", (0.72, 0.33), 0.14, 0.032, 0, {"text": "ACCESS", "color": "#a9aab0"}), ("sega", "y", (C, 0.42), 0.26, 0.075, 0, {"text": "SEGA", "color": "#d5d6da"})]

def plan(x, z):
    return np.where(z > -0.1, rect(x - 1.05, z + 0.17, 0.51, 0.68, 0.40), rect(x - 1.05, z + 0.17, 0.51, 0.68, 0.10))
MOVE = {"pivot": (1.05, 0.59, -0.82), "turn": -62, "split": ("drive",), "whole": ("grip",),
        "lid": lambda p: both(plan(p[0], p[2]) + 0.004, 0.545 - p[1]), "bay": lambda p: both(plan(p[0], p[2]), 0.40 - p[1])}

def parts():
    def plan(x, z, g=0.0):
        """Rechts vorn ein großer Bogen."""
        return np.where((x > 0) & (z > 0), rect(x, z - 0.02, 1.72, 1.10, 0.62), rect(x, z - 0.02, 1.72, 1.10, 0.10)) + g
    def tray(p):
        x, y, z = p
        d = rise(plan(x, z), y, 0.03, 0.235, 0.05)
        d = groove(d, y - 0.12, 0.006, 0.012)
        return d
    def roof(x, z):
        return 0.62 - 0.03 * ss(0.0, 0.7, z)
    def drive(p):
        x, y, z = p
        side = np.where(z > 0, rect(x - 1.05, z - 0.0, 0.60, 1.00, 0.45), rect(x - 1.05, z, 0.60, 1.00, 0.07))
        d = both(both(side, y - roof(x, z), 0.05), 0.20 - y)
        # Vorn eine breite glatte Rundung
        d = both(d, 0.78 * (y - 0.58) + 0.63 * (z - 0.80), 0.10)
        top = y - roof(x, z)
        lid = np.where(z > -0.1, rect(x - 1.05, z + 0.17, 0.51, 0.68, 0.40), rect(x - 1.05, z + 0.17, 0.51, 0.68, 0.10))
        d = groove(d, np.where(y > 0.5, lid, 1), 0.007, 0.02)
        a, b = turn(x - 1.12, z - 0.24, 12)
        d = cut(d, both(hyp(a, b * 2.1) - 0.27, -top - 0.022), 0.008)
        rib = np.abs(np.mod(x, 0.05) - 0.025) - 0.011
        d = cut(d, both(both(rib, rect(x - 1.05, z + 0.935, 0.52, 0.045, 0.0)), -top - 0.05), 0.003)
        return cut(d, both(rect(x - 1.42, y - 0.40, 0.055, 0.045, 0.006), 0.45 - z), 0.004)
    def grip(p):
        x, y, z = p
        top = y - roof(x, z)
        a, b = turn(x - 1.12, z - 0.24, 12)
        r = hyp(a, b * 2.1)
        return both(r - 0.262, slab(top, -0.06, 0.012 - 0.10 * (r / 0.26) ** 2 * 0.3), 0.010)
    def lamp(p):
        x, y, z = p
        return rise(rect(x - 0.60, y - 0.33, 0.022, 0.012, 0.004), z, 0.7, 0.99, 0.002)
    black = "#1e1f22"
    return [("well", well(1.05, -0.17, 0.40, 0.49), "#17181a", 0.45, 0), ("tray", tray, black, 0.42, 1), ("drive", drive, "#232428", 0.24, 0), ("grip", grip, "#141517", 0.18, 0), *md2(C, UP, 1.0)]
