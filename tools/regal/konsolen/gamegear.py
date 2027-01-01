from formen import *

H, T = 1.12, 0.17
BOUNDS, FACES = ((-1.15, 1.15), (-0.05, 1.3), (-0.6, 0.5)), 18000
at = lambda u, v: spot(u, v, T + 0.004, H)
PRINTS = [("logo", "z", at(-0.545, 0.335), 0.16, 0.085, 0, {"color": "#d9dade"}), ("one", "z", at(0.625, 0.120), 0.035, 0.045, 0, {"text": "1", "color": "#d9dade"}),
          ("two", "z", at(0.795, 0.238), 0.035, 0.045, 0, {"text": "2", "color": "#d9dade"}), ("start", "z", at(0.795, 0.325), 0.100, 0.026, 0, {"text": "START", "color": "#d9dade"}), ("power", "z", at(-0.510, 0.180), 0.065, 0.017, 0, {"text": "POWER", "color": "#d9dade"})]
PAD, KEYS, START = (-0.830, 0.120), ((0.667, 0.025), (0.835, 0.145)), (0.690, 0.310)
MID = (-0.030, 0.150)

def outline(u, v):
    """Oben knappe, unten große runde Ecken."""
    a, b = np.abs(u) - 1.025 + 0.055 * ss(-0.35, 0.56, v), np.abs(v) - 0.555 + 0.045 * (u / 1.03) ** 4
    return np.where(v < 0, both(a, b, 0.20), both(a, b, 0.07))
def glass(u, v):
    """Schwarzes Feld, nach unten schmaler, mit runden Ecken."""
    return poly(u, v, [(-0.610, 0.405), (-0.30, 0.425), (0.28, 0.425), (0.590, 0.405), (0.585, 0.350), (0.400, -0.165), (0.345, -0.200), (-0.365, -0.200), (-0.420, -0.165), (-0.605, 0.350)]) - 0.065
def parts():
    def body(p):
        u, v, w = lean(p, H)
        t = T + 0.02 * ss(0.5, 0.62, np.abs(u)) * ss(1.05, 0.8, np.abs(u))
        d = both(outline(u, v), np.maximum(w - t, -w - T), 0.07)
        d = groove(d, w, 0.005, 0.01)
        d = pocket(d, glass(u, v) - 0.008, w, T - 0.05, 0.01)
        for x in (-1, 1):
            # Fuge von der oberen Kante schräg hinunter zum Feld
            a, b = turn(u - x * 0.735, v - 0.46, x * -19)
            d = cut(d, both(both(np.abs(a) - 0.003, 0.02 - v), T - 0.012 - w), 0.002)
        # Mulden für die Daumen: links um das Steuerkreuz, rechts um die beiden Tasten
        d = cut(d, hyp(hyp(u - PAD[0], v - PAD[1]), w - T - 0.90) - 0.917, 0.03)
        a, b = turn(u - 0.750, v - 0.085, 35.5)
        d = cut(d, hyp(hyp(np.maximum(np.abs(a) - 0.103, 0), b), w - T - 0.62) - 0.632, 0.03)
        d = pocket(d, hyp(u - PAD[0], v - PAD[1]) - 0.134, w, T - 0.05, 0.006)
        for x, y in KEYS:
            d = pocket(d, hyp(u - x, v - y) - 0.069, w, T - 0.06, 0.005)
        d = pocket(d, moon(u, v) - 0.005, w, T - 0.05, 0.004)
        for i in range(6):
            for j in range(5):
                if (i, j) not in ((0, 0), (5, 0), (0, 4), (5, 4)):
                    d = pocket(d, hyp(u + 0.740 - (i - 2.5) * 0.044, v + 0.300 - (j - 2) * 0.040) - 0.0115, w, T - 0.06, 0.002)
        return d
    def moon(u, v):
        """START: ein Halbmond am Rand des Feldes."""
        return both(hyp(u - START[0], v - START[1]) - 0.058, -(u - START[0]) * 0.94 - (v - START[1]) * -0.34 - 0.018, 0.008)
    def face(p):
        u, v, w = lean(p, H)
        d = rise(glass(u, v), w, 0.05, T + 0.004, 0.010)
        return pocket(d, rect(u - MID[0], v - MID[1], 0.392, 0.312, 0.012), w, T - 0.05, 0.004)
    def frame(p):
        """Grauer Rahmen, der zum Bild hin abfällt."""
        u, v, w = lean(p, H)
        q = rect(u - MID[0], v - MID[1], 0.388, 0.308, 0.010)
        return cut(rise(q, w, 0.05, T + 0.022, 0.006), np.maximum(q + 0.020 + np.maximum(T + 0.022 - w, 0) * 0.9, T - 0.02 - w), 0.004)
    def screen(p):
        u, v, w = lean(p, H)
        return rise(rect(u - MID[0], v - MID[1], 0.340, 0.262, 0.004), w, 0.05, T - 0.010, 0.001)
    def pad(p):
        """Runde Wippe, darin das Kreuz nur als Kanten."""
        u, v, w = lean(p, H)
        x, y = u - PAD[0], v - PAD[1]
        r = hyp(x, y)
        d = both(r - 0.128, np.maximum(0.05 - w, w - T - 0.020 - 0.9 * r ** 2), 0.012)
        a, b = turn(x, y, 45)
        return cut(d, both(np.minimum(np.abs(a), np.abs(b)) - 0.0045, np.maximum(T + 0.012 + 0.9 * r ** 2 - w, 0.030 - r)), 0.003)
    def ab(p):
        u, v, w = lean(p, H)
        return least(*[both(hyp(u - x, v - y) - 0.064, slab(w, 0.05, T + 0.034 - 1.6 * hyp(u - x, v - y) ** 2), 0.014) for x, y in KEYS])
    def start(p):
        u, v, w = lean(p, H)
        return rise(moon(u, v), w, 0.05, T + 0.018, 0.008)
    def lamp(p):
        u, v, w = lean(p, H)
        return rise(hyp(u + 0.510, v - 0.225) - 0.013, w, 0.05, T + 0.0065, 0.002)
    black = "#26272b"
    return [("body", body, black, 0.48, 1), ("face", face, "#121216", 0.14, 0), ("frame", frame, "#4b4d53", 0.34, 0), ("screen", screen, "#3a4148", 0.08, 0), ("pad", pad, "#101012", 0.14, 0),
            ("ab", ab, "#101012", 0.14, 0), ("start", start, "#3a55c8", 0.25, 0), ("lamp", lamp, "#8a1a14", 0.2, 0), ("holder", holder(body, 0.55, 0.25), "#141416", 0.45, 1)]
