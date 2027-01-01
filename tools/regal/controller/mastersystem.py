"""Master System: schwarzer Riegel mit vertieftem Feld, graue Kacheln, rote Streifen."""
from _pad import *

T = 0.085
P = Pad(0.50, T)
BOUNDS, FACES, FAR = bounds(0.70, 0.66), 30000, 0.03
CAPS = ((0.205, -0.065), (0.405, -0.065))
X, Y, LOW = -0.285, 0.0, T - 0.022
WHITE = "#dcdcdf"
PRINTS = [P.print("logo", 0.010, -0.050, 0.145, 0.058, color=WHITE), P.print("pad", X, 0.196, 0.20, 0.022, text="CONTROL PAD", color=WHITE), P.print("one", 0.205, 0.040, 0.10, 0.019, text="1 START", color=WHITE), P.print("two", 0.405, 0.040, 0.02, 0.019, text="2", color=WHITE)]

def parts():
    square = lambda u, v: rect(u - X, v - Y, 0.205, 0.222, 0.004)
    strip = lambda u, v: rect(u - 0.235, v + 0.050, 0.322, 0.128, 0.004)
    def body(u, v, w):
        d = groove(pillow(rect(u, v, 0.56, 0.25, 0.022), w, T, T, 0.014), w + 0.012, 0.003, 0.006)
        return pocket(d, np.minimum(square(u, v), strip(u, v)) - 0.003, w, LOW - 0.006, 0.004)
    plane = lambda u, v, w: rise(np.minimum(square(u, v), strip(u, v)), w, 0.02, LOW, 0.001)
    def tiles(u, v, w):
        x, y = u - X, v - Y + 0.012
        # Vier Trapeze um die Wippe, getrennt durch die Diagonalen
        q = np.maximum(rect(x, y, 0.168, 0.168, 0.004), 0.006 - np.abs(np.abs(x) - np.abs(y)) * 0.7071)
        q = np.minimum(q, least(*[rect(u - a, v - b, 0.088, 0.088, 0.003) for a, b in CAPS]))
        for a, b in CAPS:
            q = np.maximum(q, 0.064 - hyp(u - a, v - b))
        return rise(q, w, LOW - 0.03, LOW + 0.003, 0.001)
    def red(u, v, w):
        q = rect(u - X, v - Y + 0.012, 0.184, 0.184, 0.012)
        q = np.maximum(np.abs(q) - 0.0050, both(np.abs(u - X) - 0.110, 0.15 - v) * -1)
        q = np.minimum(q, least(*[rect(u - a, v - 0.051, 0.088, 0.020) for a, b in CAPS]))
        return rise(q, w, LOW - 0.03, LOW + 0.0030, 0.0005)
    def ribs(u, v, w):
        return rise(both(np.abs(np.mod(u - 0.010, 0.028) - 0.014) - 0.0075, np.maximum(rect(u - 0.010, v + 0.050, 0.083, 0.110), -rect(u - 0.010, v + 0.050, 0.080, 0.036))), w, LOW - 0.02, LOW + 0.007, 0.002)
    def pad(u, v, w):
        x, y = u - X, v - Y + 0.012
        q = hyp(x, y)
        d = rise(rect(x, y, 0.136, 0.136, 0.060), w, 0.02, LOW + 0.034 + 0.35 * q ** 2, 0.010) * 0.97
        d = cut(d, hyp(q, w - LOW - 0.060) - 0.046, 0.006)
        for k in range(8):
            a, b = turn(x, y, 45 * k)
            d = cut(d, both(rect(a, b - 0.086, 0.0065, 0.020, 0.0065), LOW + 0.028 + 0.35 * q ** 2 - w), 0.002)
        return d
    solid = P.flat(body)
    return [("body", solid, "#1c1c1e", 0.42, 0.4), ("plane", P.flat(plane), "#0e0e10", 0.18, 0), ("tiles", P.flat(tiles), "#55565b", 0.45, 0), ("red", P.flat(red), "#c3271f", 0.4, 0), ("ribs", P.flat(ribs), "#1a1a1c", 0.4, 0),
            ("pad", P.flat(pad), "#151517", 0.34, 0), ("keys", P.flat(lambda u, v, w: least(*[dot(x, y, 0.059, LOW, 0.030, 0.010, -0.9)(u, v, w) for x, y in CAPS])), "#19191b", 0.38, 0), P.holder(solid, 0.32, 0.16)]
