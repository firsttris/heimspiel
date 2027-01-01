"""Saturn, erste Ausführung: glänzendes Feld, unten kantige Griffe, oben der Höcker für das Kabel."""
from _pad import *

T = 0.11
P = Pad(0.86, T)
BOUNDS, FACES, FAR = bounds(0.92, 1.20, 0.65), 30000, 0.03
INK = "#c9cacf"
SHAPE = mirrored([(0, 0.585), (0.20, 0.562), (0.40, 0.500), (0.58, 0.390), (0.72, 0.235), (0.795, 0.06), (0.806, -0.11), (0.783, -0.27), (0.776, -0.300), (0.735, -0.360), (0.710, -0.376), (0.500, -0.424), (0.472, -0.418), (0.450, -0.392), (0.305, -0.195), (0.280, -0.178), (0.13, -0.160), (0, -0.157)])
X, Y = -0.425, 0.165
LOW = ((0.325, 0.060), (0.480, 0.118), (0.620, 0.205))
UP = ((0.290, 0.205), (0.408, 0.277), (0.530, 0.330))
PRINTS = [P.print("logo", 0.0, 0.390, 0.25, 0.085, color=INK), P.print("start", 0.015, 0.232, 0.085, 0.022, text="START", color=INK), *[P.print(k, *q, 0.032, 0.036, text=k.upper(), color="#85868d") for k, q in zip("abcxyz", LOW + UP)]]

def parts():
    def gloss(u, v):
        a, q = np.abs(u), hyp(u, v + 0.55)
        band = np.minimum(both(slab(q, 0.615, 1.035), a - 0.27), both(q - 1.035, np.maximum(a - 0.43, 0.20 - v)))
        return join(hyp(a - 0.435, v - 0.165) - 0.283, band, 0.05)
    def body(u, v, w):
        a = np.abs(u)
        d = plate(SHAPE(u, v), w, T - 0.045 * ss(-0.12, -0.42, v) - 0.03 * ss(0.42, 0.60, v), 0.13, 0.040, 0.06)
        d = groove(d, w + 0.045, 0.003, 0.006)
        # Höcker, aus dem das Kabel kommt
        hump = poly(a, v, [(-0.3, 0.40), (0.245, 0.40), (0.235, 0.575), (0.165, 0.665), (0, 0.672), (-0.3, 0.672)]) - 0.012
        d = join(d, plate(hump, w, T - 0.030, 0.12, 0.022, 0.05), 0.004)
        d = pocket(d, gloss(u, v) - 0.004, w, T - 0.022, 0.003)
        return d
    def plane(u, v, w):
        d = rise(gloss(u, v), w, T - 0.08, T + 0.002, 0.010)
        q = hyp(u - X, v - Y)
        d = cut(d, hyp(q, w - T - 0.42) - 0.476, 0.006)
        for x, y in LOW:
            d = pocket(d, hyp(u - x, v - y) - 0.074, w, T - 0.04, 0.005)
        for x, y in UP:
            d = pocket(d, hyp(u - x, v - y) - 0.054, w, T - 0.04, 0.005)
        return pocket(d, rect(u - 0.015, v - 0.165, 0.073, 0.036, 0.036), w, T - 0.03, 0.006)
    def pad(u, v, w):
        """Runde Wippe mit vier Mulden."""
        x, y = u - X, v - Y
        q = hyp(x, y)
        d = both(q - 0.172, slab(w, T - 0.07, T + 0.024 - 0.55 * q ** 2), 0.012)
        for i, j in ((0, 1), (1, 0), (0, -1), (-1, 0)):
            d = cut(d, hyp(hyp(x - i * 0.118, y - j * 0.118), w - T - 0.038) - 0.038, 0.006)
        return d
    def shoulders(u, v, w):
        a = np.abs(u)
        return both(both(SHAPE(u, v) - 0.006, slab(w, -0.060, 0.058), 0.014), both(slab(a, 0.262, 0.700), 0.262 - v, 0.01), 0.008)
    solid = P.flat(body)
    knobs = lambda spots, r: P.flat(lambda u, v, w: least(*[dot(x, y, r, T, 0.032, 0.012, -0.9)(u, v, w) for x, y in spots]))
    return [("body", solid, "#1e1e20", 0.55, 0.5), ("plane", P.flat(plane), "#0c0c0e", 0.10, 0), ("shoulders", P.flat(shoulders), "#2c2c30", 0.45, 0), ("pad", P.flat(pad), "#0f0f11", 0.14, 0), ("low", knobs(LOW, 0.069), "#212124", 0.35, 0),
            ("up", knobs(UP, 0.049), "#212124", 0.35, 0), ("start", P.flat(lambda u, v, w: rise(rect(u - 0.015, v - 0.165, 0.060, 0.024, 0.024), w, T - 0.05, T + 0.010, 0.008)), "#1a1a1c", 0.35, 0), P.holder(solid, 0.70, 0.2, 0.05)]
