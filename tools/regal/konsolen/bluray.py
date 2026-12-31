"""Ein flacher Blu-ray-Player für Filme und Serien."""
from formen import *

BOUNDS, FACES = ((-1.6, 1.6), (-0.05, 0.62), (-1.05, 1.05)), 24000
X, Y = -0.42, 0.335                                    # Mitte der Schublade
MOVE = {"slide": 1.2, "cut": ("shell", "front"), "whole": ("tray", "plate"), "lid": lambda p: rect(p[0] - X, p[1] - Y, 0.70, 0.085),
        "bay": lambda p: both(rect(p[0] - X, p[1] - Y + 0.004, 0.655, 0.056), -0.50 - p[2])}
title = lambda text, color: [("title", "z", (0.86, 0.455), 0.30, 0.040, 0, {"text": text, "color": color})]
PRINTS = title("Blu-ray", "#a9abb2")

def parts(body="#1a1a1d", face="#0e0e10", tongue="#111113", shine=0.10, light="#2f6fd0"):
    def shell(p):
        x, y, z = p
        d = both(rect(x, z + 0.02, 1.50, 0.90, 0.02), slab(y, 0.055, 0.50), 0.014)
        rib = np.abs(np.mod(x, 0.07) - 0.035) - 0.014
        return cut(d, both(both(rib, rect(x, z + 0.55, 0.95, 0.20, 0.0)), 0.485 - y), 0.004)
    def front(p):
        x, y, z = p
        d = both(rect(x, y - 0.278, 1.505, 0.228, 0.014), slab(z, 0.70, 0.915), 0.012)
        d = cut(d, both(rect(x - X, y - Y, 0.690, 0.078, 0.006), 0.890 - z), 0.003)
        return groove(d, np.where(z > 0.8, y - 0.215, 1), 0.003, 0.008)
    def tray(p):
        x, y, z = p
        return rise(rect(x - X, y - Y, 0.683, 0.071, 0.005), z, 0.892, 0.920, 0.004)
    def window(p):
        x, y, z = p
        return rise(rect(x - 0.86, y - 0.335, 0.34, 0.062, 0.006), z, 0.8, 0.9165, 0.001)
    def knobs(p):
        x, y, z = p
        return least(*[rise(hyp(x - a, y - 0.135) - 0.026, z, 0.8, 0.928, 0.006) for a in (0.98, 1.10, 1.22)], rise(hyp(x + 1.32, y - 0.32) - 0.050, z, 0.8, 0.930, 0.008))
    def lamp(p):
        x, y, z = p
        return rise(rect(x + 1.32, y - 0.225 + 0.09, 0.030, 0.006, 0.004), z, 0.8, 0.918, 0.001)
    def feet(p):
        x, y, z = p
        return rise(hyp(np.abs(x) - 1.22, np.abs(z + 0.02) - 0.66) - 0.10, y, 0, 0.07, 0.008)
    return [("shell", shell, body, 0.42, 1), ("front", front, face, shine, 0), ("tray", tray, tongue, shine, 0), ("plate", drawer((X - 0.645, X + 0.645), (Y - 0.034, Y + 0.010), (-0.35, 0.90), (X, 0.27)), "#1d1d20", 0.4, 0),
            ("window", window, "#15181d", 0.05, 0), ("knobs", knobs, "#8f9197", 0.2, 0), ("lamp", lamp, light, 0.2, 0), ("feet", feet, "#0a0a0b", 0.8, 0)]
