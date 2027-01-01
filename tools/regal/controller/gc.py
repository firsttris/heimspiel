"""Nach Maß: Die Lagen sind in Bildpunkten von vorn angegeben, 583 davon sind eine Einheit."""
from _pad import *

H, T = 1.10, 0.12
P = Pad(H, T)
BOUNDS, FACES, FAR = bounds(0.90, 1.24, 0.75), 30000, 0.03
at = lambda x, y: ((x - 503) / 583, (395 - y) / 583)
GRIP = outline(np.array([at(*p) for p in [(790, 300), (870, 285), (906, 340), (917, 440), (925, 540), (921, 630), (907, 682), (884, 709), (858, 717), (830, 704), (810, 665), (797, 590), (783, 530), (760, 470), (742, 390)]]))
STICK, CROSS, YELLOW = at(252, 268), at(363, 453), at(638, 455)
A, B, START = at(755, 270), at(660, 317), at(501, 280)
BEANS = {"y": 1.85, "x": 0.19}
AROUND = 0.157
bean = lambda k: (A[0] + AROUND * np.cos(BEANS[k]), A[1] + AROUND * np.sin(BEANS[k]))
PRINTS = [P.print("logo", 0.0, 0.400, 0.30, 0.072, color="#c9c6e6"), P.print("pause", 0.0, 0.265, 0.165, 0.020, text="START/PAUSE", color="#3a3180"),
          P.print("a", *A, 0.055, 0.066, text="A", color="#14806a"), P.print("b", *B, 0.034, 0.042, text="B", color="#8c1a20"),
          P.print("x", *bean("x"), 0.034, 0.042, text="X", color="#8f8f9c"), P.print("y", *bean("y"), 0.034, 0.042, text="Y", color="#8f8f9c")]

def parts():
    big = lambda a, v: hyp(a - 0.430, v - 0.212) - 0.254
    small = lambda a, v: hyp(a - 0.236, v + 0.100) - 0.184
    arch = lambda u, v: both(both(hyp(u, v + 0.225) - 0.777, 0.103 + 0.10 * u ** 2 - v, 0.02), np.abs(u) - 0.42)
    lobes = lambda a, v: join(big(a, v), small(a, v), 0.085)
    def body(u, v, w):
        a = np.abs(u)
        d = plate(lobes(a, v), w, T, 0.13, 0.036, 0.06)
        # Die Mitte liegt tiefer als die beiden Seiten und fällt nach oben ab.
        d = join(d, plate(arch(u, v), w, T - 0.028 - 0.045 * ss(0.30, 0.56, v) ** 2, 0.13, 0.04, 0.06), 0.008)
        drop = 0.055 + 0.07 * ss(0.05, -0.50, v)
        d = join(d, plate(GRIP(a, v), w, T - drop, 0.20, 0.098, 0.10), 0.016)
        d = groove(d, w + 0.03 + 0.05 * ss(0.5, 0.72, a), 0.003, 0.007)
        # Trichter um den linken Stick, darin das Achteck
        q = hyp(u - STICK[0], v - STICK[1])
        d = cut(d, hyp(q, w - T - 0.385) - 0.420, 0.008)
        d = pocket(d, hexa(u - STICK[0], v - STICK[1], 0.116), w, T - 0.10, 0.005)
        d = pocket(d, hexa(u - YELLOW[0], v - YELLOW[1], 0.113), w, T - 0.08, 0.005)
        x, y = u - CROSS[0], v - CROSS[1]
        d = cut(d, hyp(hyp(x, y), w - T - 0.60) - 0.612, 0.006)
        d = pocket(d, cross(x, y, 0.102, 0.041, 0.010), w, T - 0.08, 0.004)
        for (x, y), r in ((A, 0.089), (B, 0.058), (START, 0.036)):
            d = pocket(d, hyp(u - x, v - y) - r, w, T - 0.09, 0.003)
        return pocket(d, kidney(u, v) - 0.004, w, T - 0.08, 0.003)
    def kidney(u, v):
        x, y = u - A[0], v - A[1]
        q, out = hyp(x, y), np.full_like(u, 9.0)
        for m in BEANS.values():
            k = np.clip(np.angle(np.exp(1j * (np.arctan2(y, x) - m))), -0.235, 0.235) + m
            out = np.minimum(out, hyp(x - AROUND * np.cos(k), y - AROUND * np.sin(k)) - 0.041)
        return out
    beans = lambda u, v, w: rise(kidney(u, v), w, T - 0.07, T + 0.030, 0.014)
    def knob(x, y, r, up):
        return P.flat(lambda u, v, w: both(hyp(u - x, v - y) - r, slab(w, T - 0.08, T + up - 1.0 * hyp(u - x, v - y) ** 2), 0.011) * 0.97)
    def stick(u, v, w):
        q = hyp(u - STICK[0], v - STICK[1])
        skirt = both(hexa(u - STICK[0], v - STICK[1], 0.112), hyp(q, w - T + 0.115) - 0.150)
        return least(lathe(*STICK, 0.086, 0.125, 0.55, 0.9, True)(u, v, w - T), skirt)
    def yellow(u, v, w):
        q = hyp(u - YELLOW[0], v - YELLOW[1])
        skirt = both(hexa(u - YELLOW[0], v - YELLOW[1], 0.109), hyp(q, w - T + 0.14) - 0.172)
        return join(skirt, rise(q - 0.060, w, T - 0.05, T + 0.095 + 0.6 * q ** 2, 0.012), 0.02)
    def plus(u, v, w):
        x, y = u - CROSS[0], v - CROSS[1]
        q = hyp(x, y)
        d = rise(cross(x, y, 0.096, 0.035, 0.007), w, T - 0.07, T + 0.026 + 0.4 * q ** 2, 0.008) * 0.95
        d = cut(d, both(q - 0.020, T + 0.022 - w), 0.003)
        for k, (i, j) in enumerate(((0, 1), (1, 0), (0, -1), (-1, 0))):
            d = cut(d, both(np.abs(arrow(x - i * 0.066, y - j * 0.066, k, 0.022)) - 0.0032, T + 0.022 + 0.4 * q ** 2 - w), 0.001)
        return d
    def shoulders(u, v, w):
        a = np.abs(u)
        d = both(both(big(a, v) - 0.030, slab(w, -0.15, 0.035), 0.026), rect(a - 0.455, v - 0.44, 0.145, 0.14, 0.03), 0.012)
        return cut(d, big(a, v) + 0.03)
    solid = P.flat(body)
    return [("body", solid, "#473c96", 0.36, 0.35), ("shoulders", P.flat(shoulders), "#a9a9b4", 0.4, 0), ("stick", P.flat(stick), "#b4b4bc", 0.42, 0), ("c", P.flat(yellow), "#eab513", 0.36, 0),
            ("pad", P.flat(plus), "#aaaab4", 0.4, 0), ("a", knob(*A, 0.085, 0.040), "#1fa287", 0.24, 0), ("b", knob(*B, 0.054, 0.032), "#c0202a", 0.24, 0),
            ("beans", P.flat(beans), "#b0b0ba", 0.34, 0), ("start", knob(*START, 0.032, 0.020), "#c4c4cc", 0.36, 0), P.holder(solid, 0.72, 0.2, 0.05)]
