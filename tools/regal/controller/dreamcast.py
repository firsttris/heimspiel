"""Nach Maß: Die Lagen sind in Bildpunkten eines leicht gedrehten Fotos angegeben, 655 davon sind eine Einheit."""
from _pad import *

H, T = 1.46, 0.14
P = Pad(H, T)
BOUNDS, FACES, FAR = bounds(0.96, 1.62, 0.85), 30000, 0.03
def at(x, y):
    """Dreht gerade und nimmt die Verkürzung nach unten heraus."""
    u, v = (x - 408) * 0.994 + (y - 400) * 0.108, -(y - 400) * 0.994 + (x - 408) * 0.108
    return u / 655, v / 655 * 0.90 + 0.155
HALF = [at(*p) for p in [(530, 4), (610, 45), (680, 108), (738, 172), (800, 190), (856, 203), (897, 228), (918, 285), (929, 360), (931, 440), (925, 540), (912, 650), (894, 760), (868, 860), (828, 955), (782, 1026), (745, 1066), (718, 1078), (697, 1062), (678, 1015), (660, 955), (632, 905), (560, 872), (480, 852)]]
top, low = at(452, -12)[1], at(372, 838)[1]
FACE = outline(np.array([(0, top), *HALF, (0, low), *[(-u, v) for u, v in reversed(HALF)]]))
STICK, CROSS, START = (-0.575, 0.395), (-0.535, 0.055), (0.0, -0.315)
KEYS = {"y": at(743, 365), "x": at(641, 440), "b": at(828, 460), "a": at(725, 535)}
DISC, WINDOW = (0.0, 0.175, 0.535), (0.0, 0.300)
INK = {"a": "#8e1d17", "b": "#1b3f86", "x": "#97740a", "y": "#17662e"}
PRINTS = [P.print("logo", 0.0, 0.575, 0.22, 0.085, color="#8f9298")] + [P.print(k, x, y, 0.040, 0.050, text=k.upper(), color=INK[k]) for k, (x, y) in KEYS.items()] + [P.print("start", 0.0, -0.395, 0.095, 0.022, text="START", color="#a5a7aa")]

def front(u, v):
    """Die Scheibe in der Mitte steht vor, die Griffe fallen nach außen und unten ab."""
    q = hyp(u - DISC[0], v - DISC[1])
    return T - 0.030 * ss(0.50, 0.62, q) - 0.06 * ss(0.50, 0.85, np.abs(u)) ** 2 - 0.13 * ss(-0.15, -0.72, v) ** 2
def cover(u, v):
    """Klappe über dem Steckplatz: oben gerade, unten halbrund."""
    wide = 0.245 + 0.05 * ss(0.1, 0.7, v)
    return np.where(v < 0.19, hyp(u, v - 0.19) - 0.245, np.abs(u) - wide)

def parts():
    def body(u, v, w):
        a, lid = np.abs(u), front(u, v)
        q = FACE(u, v)
        d = plate(q, w, lid, 0.15 + 0.06 * ss(0.3, 0.6, a), 0.060, 0.11)
        d = groove(d, w + 0.045, 0.003, 0.007)
        # Rundum läuft eine feine Fuge um die Scheibe.
        d = cut(d, both(np.abs(hyp(u - DISC[0], v - DISC[1]) - DISC[2]) - 0.0035, lid - 0.012 - w), 0.002)
        d = pocket(d, cover(u, v) - 0.004, w, T - 0.05, 0.003)
        x, y = u - STICK[0], v - STICK[1]
        ring_ = hyp(x, y)
        d = join(d, both(ring_ - 0.160 + 0.5 * np.maximum(w - T + 0.02, 0), slab(w, 0, T + 0.026), 0.012), 0.02)
        d = pocket(d, ring_ - 0.103, w, T - 0.03, 0.006)
        x, y = u - CROSS[0], v - CROSS[1]
        d = pocket(d, cross(x, y, 0.126, 0.052, 0.010), w, T - 0.12, 0.004)
        for x, y in KEYS.values():
            d = pocket(d, hyp(u - x, v - y) - 0.061, w, T - 0.12, 0.003)
        return pocket(d, tri(u, v) - 0.006, w, T - 0.16, 0.003)
    tri = lambda u, v: arrow(u - START[0], v - START[1], 0, 0.072)
    def card(u, v, w):
        d = both(both(cover(u, v), FACE(u, v) + 0.012), slab(w, 0.0, T - 0.002 - 0.03 * ss(0.45, 0.72, v)), 0.006)
        x, y = u - WINDOW[0], v - WINDOW[1]
        return cut(d, both(rect(x, y, 0.180, 0.165, 0.03) - 0.25 * np.maximum(w - T + 0.045, 0), T - 0.050 - w), 0.008)
    def vmu(u, v, w):
        x, y = u - WINDOW[0], v - WINDOW[1]
        d = rise(rect(x, y, 0.177, 0.162, 0.03), w, 0.0, T - 0.040, 0.004)
        return pocket(d, rect(x, y, 0.135, 0.108, 0.010), w, T - 0.052, 0.003)
    screen = lambda u, v, w: rise(rect(u - WINDOW[0], v - WINDOW[1], 0.134, 0.107, 0.010), w, 0.01, T - 0.049, 0.001)
    def stick(u, v, w):
        q = hyp(u - STICK[0], v - STICK[1])
        d = least(lathe(*STICK, 0.090, 0.110, 0.6, 1.4)(u, v, w - T), both(hyp(q, w - T + 0.09) - 0.125, T - 0.06 - w))
        # Noppen auf dem Kopf
        x, y = (np.abs((k - c + 0.011) % 0.022 - 0.011) for k, c in ((u, STICK[0]), (v, STICK[1])))
        return least(d, both(hyp(hyp(x, y), w - T - 0.108 + 1.4 * q ** 2) - 0.0052, q - 0.068))
    def plus(u, v, w):
        x, y = u - CROSS[0], v - CROSS[1]
        q, lid = hyp(x, y), front(*CROSS)
        d = rise(cross(x, y, 0.119, 0.045, 0.008), w, T - 0.11, lid + 0.034 + 0.35 * q ** 2, 0.010) * 0.95
        return cut(d, hyp(q, w - lid - 0.075) - 0.050, 0.005)
    def key(k):
        x, y = KEYS[k]
        lid = front(x, y)
        return P.flat(lambda u, v, w: both(hyp(u - x, v - y) - 0.057, slab(w, T - 0.11, lid + 0.036 - 1.6 * hyp(u - x, v - y) ** 2), 0.011) * 0.97)
    start = lambda u, v, w: rise(tri(u, v), w, 0.0, front(*START) + 0.020, 0.008)
    def triggers(u, v, w):
        a = np.abs(u)
        d = both(both(FACE(a, v) - 0.035, slab(w, -0.17, 0.005), 0.03), rect(a - 0.640, v - 0.50, 0.115, 0.14, 0.03), 0.014)
        return cut(d, FACE(a, v) + 0.03)
    solid = P.flat(body)
    return [("body", solid, "#b2b3b1", 0.42, 0.35), ("card", P.flat(card), "#a0a2a2", 0.40, 0.2), ("vmu", P.flat(vmu), "#b2b3b1", 0.4, 0), ("screen", P.flat(screen), "#4f6f5e", 0.14, 0), ("triggers", P.flat(triggers), "#a0a2a2", 0.42, 0),
            ("stick", P.flat(stick), "#8f9191", 0.5, 0), ("pad", P.flat(plus), "#a8a9a8", 0.4, 0), ("y", key("y"), "#3fae5c", 0.22, 0), ("b", key("b"), "#2c66bd", 0.22, 0), ("a", key("a"), "#d23a30", 0.22, 0), ("x", key("x"), "#edc012", 0.22, 0),
            ("start", P.flat(start), "#a8a9a8", 0.36, 0), P.holder(solid, 0.74, 0.2, 0.06)]
