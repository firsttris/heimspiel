from formen import *

BOUNDS, FACES = ((-0.8, 0.8), (-0.05, 1.05), (-0.95, 0.6)), 16000
D, H, BACK, DEG = 0.37, 0.72, 0.36, 22
INK = "#d6dadd"
PRINTS = [("logo", "z", (0.0, 0.156), 0.30, 0.040, 0, {"color": INK}), ("select", "y", (-0.19, 0.318), 0.12, 0.026, 0, {"text": "SELECT", "color": INK}),
          ("home", "y", (0.0, 0.318), 0.10, 0.026, 0, {"text": "HOME", "color": INK}), ("start", "y", (0.19, 0.318), 0.10, 0.026, 0, {"text": "START", "color": INK})]
FOUR = ((0.61, -0.12), (0.535, -0.045), (0.535, -0.195), (0.46, -0.12))

def parts():
    lid = lambda p: lean(p, H, DEG, 0.125, BACK)
    def low(p):
        x, y, z = p
        d = rise(rect(x, z, 0.67, D, 0.055), y, 0.012, 0.125, 0.014)
        # Zwei Schichten, die obere steht über.
        d = cut(d, both(slab(y, -1, 0.078), -(rect(x, z, 0.67, D, 0.055) + 0.022)), 0.004)
        d = pocket(d, rect(x, z + 0.075, 0.345, 0.262, 0.02), y, 0.10, 0.004)
        d = pocket(d, hyp(x + 0.53, z + 0.155) - 0.098, y, 0.095, 0.006)
        d = pocket(d, hyp(x + 0.53, z - 0.115) - 0.098, y, 0.117, 0.006)
        for a, b in FOUR:
            d = pocket(d, hyp(x - a, z - b) - 0.040, y, 0.10, 0.003)
        return pocket(d, rect(x, z - 0.255, 0.305, 0.034, 0.012), y, 0.10, 0.004)
    def top(p):
        u, v, w = lid(p)
        d = rise(rect(u, v, 0.67, H / 2, 0.055), w, -0.04, 0.04, 0.014)
        return pocket(d, rect(u, v, 0.655, H / 2 - 0.015, 0.045), w, 0.02, 0.003)
    def pane(p):
        u, v, w = lid(p)
        d = rise(rect(u, v, 0.651, H / 2 - 0.019, 0.042), w, 0.0, 0.037, 0.003)
        for s in (-1, 1):
            for i, j in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (1.4, 1.4), (1.4, -1.4), (-1.4, 1.4), (-1.4, -1.4)):
                d = pocket(d, hyp(u - s * 0.545 - i * 0.026, v - 0.01 - j * 0.026) - 0.0075, w, 0.01, 0.001)
        return pocket(d, hyp(u, v - 0.305) - 0.012, w, 0.03, 0.002)
    def hinge(p):
        x, y, z = p
        d = both(hyp(y - 0.128, z + BACK) - 0.052, np.abs(x) - 0.61, 0.010)
        return groove(d, np.abs(np.abs(x) - 0.45), 0.004, 0.01)
    def glass(p):
        x, y, z = p
        u, v, w = lid(p)
        return np.minimum(rise(rect(x, z + 0.075, 0.302, 0.227, 0.004), y, 0.05, 0.1205, 0.001), rise(rect(u, v - 0.025, 0.384, 0.231, 0.004), w, 0.0, 0.0385, 0.001))
    def frame(p):
        x, y, z = p
        return rise(rect(x, z + 0.075, 0.341, 0.258, 0.018), y, 0.05, 0.119, 0.003)
    def slide(p):
        x, y, z = p
        r = hyp(x + 0.53, z + 0.155)
        return both(r - 0.075, np.maximum(0.06 - y, y - 0.132 - 0.6 * r ** 2), 0.008)
    def keys(p):
        x, y, z = p
        q = [rise(hyp(x - a, z - b) - 0.035, y, 0.05, 0.140, 0.007) for a, b in FOUR]
        return least(rise(cross(x + 0.53, z - 0.115, 0.076, 0.026, 0.008), y, 0.05, 0.138, 0.006), *q)
    def bar(p):
        x, y, z = p
        d = rise(rect(x, z - 0.255, 0.300, 0.029, 0.010), y, 0.05, 0.126, 0.004)
        return groove(d, np.abs(x) - 0.10, 0.0025, 0.01)
    def shoulder(p):
        x, y, z = p
        return both(rise(rect(x, z, 0.672, D + 0.003, 0.055), y, 0.030, 0.078, 0.008), np.maximum(0.50 - np.abs(x), z + D - 0.07), 0.006)
    def power(p):
        x, y, z = p
        return rise(rect(x - 0.445, z - 0.262, 0.027, 0.027, 0.008), y, 0.05, 0.128, 0.004)
    aqua, dark = "#147a98", "#0f5f78"
    return [("low", low, aqua, 0.22, 0), ("top", top, aqua, 0.18, 0), ("pane", pane, "#101114", 0.12, 0), ("hinge", hinge, aqua, 0.24, 0), ("glass", glass, "#23262c", 0.07, 0),
            ("frame", frame, dark, 0.25, 0), ("slide", slide, "#9a97a6", 0.5, 0), ("keys", keys, "#12708c", 0.26, 0), ("bar", bar, dark, 0.28, 0), ("power", power, "#12708c", 0.28, 0), ("shoulder", shoulder, "#101114", 0.25, 0)]
