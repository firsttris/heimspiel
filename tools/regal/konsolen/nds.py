from formen import *

BOUNDS, FACES = ((-0.8, 0.8), (-0.05, 1.05), (-0.95, 0.6)), 16000
D, H, BACK, DEG = 0.37, 0.72, 0.36, 22          # halbe Tiefe unten, Höhe des Deckels
INK = "#8d8f94"
PRINTS = [("logo", "y", (0.0, 0.325), 0.34, 0.045, 0, {"color": INK}),
          ("a", "y", (0.625, 0.055), 0.03, 0.03, 0, {"text": "A", "color": INK}), ("b", "y", (0.548, 0.135), 0.03, 0.03, 0, {"text": "B", "color": INK}),
          ("x", "y", (0.548, -0.150), 0.03, 0.03, 0, {"text": "X", "color": INK}), ("y", "y", (0.415, 0.055), 0.03, 0.03, 0, {"text": "Y", "color": INK})]

def parts():
    lid = lambda p: lean(p, H, DEG, 0.125, BACK)
    def low(p):
        x, y, z = p
        d = rise(rect(x, z, 0.665, D, 0.075), y, 0.012, 0.125, 0.028)
        d = groove(d, y - 0.085, 0.003, 0.006)
        d = pocket(d, rect(x, z + 0.01, 0.372, 0.300, 0.02), y, 0.115, 0.004)
        d = pocket(d, hyp(x + 0.525, z + 0.055) - 0.108, y, 0.117, 0.006)
        for a, b in ((0.60, -0.045), (0.525, 0.03), (0.525, -0.12), (0.45, -0.045)):
            d = pocket(d, hyp(x - a, z - b) - 0.037, y, 0.11, 0.003)
        for b in (0.215, 0.285):
            d = pocket(d, hyp(x - 0.455, z - b) - 0.021, y, 0.11, 0.002)
        # Schacht für GBA-Spiele vorn
        return cut(d, both(rect(x, y - 0.05, 0.30, 0.024, 0.01), D - 0.012 - z), 0.004)
    def top(p):
        u, v, w = lid(p)
        d = rise(rect(u, v, 0.665, H / 2, 0.075), w, -0.045, 0.045, 0.026)
        d = pocket(d, rect(u, v - 0.02, 0.372, 0.295, 0.02), w, 0.036, 0.004)
        for s in (-1, 1):
            for i in range(3):
                for j in range(2):
                    d = pocket(d, rect(u - s * (0.522 + (i - 1) * 0.052), v - 0.02 - (j - 0.5) * 0.075, 0.009, 0.024, 0.009), w, 0.01, 0.002)
        return d
    def hinge(p):
        x, y, z = p
        r = hyp(y - 0.128, z + BACK) - 0.055
        d = both(r, np.abs(x) - 0.60, 0.012)
        return groove(d, np.abs(np.abs(x) - 0.42), 0.004, 0.01)
    def inner(p):
        x, y, z = p
        u, v, w = lid(p)
        d = rise(rect(x, z + 0.01, 0.368, 0.296, 0.018), y, 0.05, 0.1195, 0.003)
        return np.minimum(d, rise(rect(u, v - 0.02, 0.368, 0.291, 0.018), w, 0.0, 0.0405, 0.003))
    def glass(p):
        x, y, z = p
        u, v, w = lid(p)
        return np.minimum(rise(rect(x, z + 0.015, 0.312, 0.236, 0.004), y, 0.05, 0.1210, 0.001), rise(rect(u, v - 0.02, 0.312, 0.236, 0.004), w, 0.0, 0.042, 0.001))
    def keys(p):
        x, y, z = p
        q = [rise(hyp(x - a, z - b) - 0.032, y, 0.05, 0.139, 0.007) for a, b in ((0.60, -0.045), (0.525, 0.03), (0.525, -0.12), (0.45, -0.045))]
        q += [rise(hyp(x - 0.455, z - b) - 0.017, y, 0.05, 0.130, 0.004) for b in (0.215, 0.285)]
        return least(rise(cross(x + 0.525, z + 0.055, 0.083, 0.029, 0.010), y, 0.05, 0.139, 0.007), *q)
    def shoulder(p):
        x, y, z = p
        return both(rise(rect(x, z, 0.669, D + 0.004, 0.075), y, 0.055, 0.118, 0.016), np.maximum(0.52 - np.abs(x), z + D - 0.075), 0.008)
    def lamps(p):
        x, y, z = p
        return least(*[rise(rect(x - 0.60, z + D - 0.135 - k, 0.012, 0.005, 0.005), y, 0.05, 0.1262, 0.001) for k in (0.0, 0.022)])
    white = "#dddde0"
    return [("low", low, white, 0.16, 0), ("top", top, white, 0.16, 0), ("hinge", hinge, "#c9cace", 0.3, 0), ("inner", inner, "#c4c6cb", 0.35, 0),
            ("glass", glass, "#1b1d22", 0.08, 0), ("keys", keys, "#d3d4d8", 0.3, 0), ("shoulder", shoulder, "#c4c6cb", 0.3, 0), ("lamps", lamps, "#4fae49", 0.2, 0)]
