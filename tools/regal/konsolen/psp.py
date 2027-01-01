from formen import *

H, T = 0.74, 0.10
BOUNDS, FACES = ((-0.98, 0.98), (-0.05, 0.95), (-0.5, 0.4)), 18000
at = lambda u, v: spot(u, v, T, H)
PRINTS = [("logo", "z", at(-0.04, -0.318), 0.18, 0.026, 0, {"color": "#c9cbd0"}),
          ("tri", "z", at(0.645, 0.165), 0.05, 0.05, 0, {"symbol": "triangle", "color": "#46b39a"}), ("circ", "z", at(0.743, 0.067), 0.05, 0.05, 0, {"symbol": "circle", "color": "#c94f55"}),
          ("ex", "z", at(0.645, -0.031), 0.05, 0.05, 0, {"symbol": "cross", "color": "#6f8fd0"}), ("sq", "z", at(0.547, 0.067), 0.05, 0.05, 0, {"symbol": "square", "color": "#c07ab4"})]
FOUR = ((0.645, 0.165), (0.743, 0.067), (0.645, -0.031), (0.547, 0.067))

def outline(u, v):
    """Oben und unten gerade, die Seiten in flachem Bogen."""
    return both(hyp(np.maximum(np.abs(u) - 0.32, 0), v) - 0.53, np.abs(v) - 0.37, 0.035)
def ends(u, v):
    """Die vier Ecken sind durchsichtig und liegen etwas tiefer; die schwarze Front ist dort ausgeschnitten."""
    a, b = np.abs(u), np.abs(v)
    return both(0.565 - a + 0.55 * (0.37 - b), 0.315 - b, 0.015)
def parts():
    def body(p):
        u, v, w = lean(p, H)
        d = both(outline(u, v), np.abs(w) - T, 0.03)
        d = groove(d, np.abs(w) - 0.045, 0.003, 0.006)
        d = cut(d, ends(u, v), 0.004)
        d = pocket(d, hyp(u + 0.670, v - 0.067) - 0.128, w, T - 0.006, 0.008)
        d = pocket(d, hyp(u - 0.645, v - 0.067) - 0.128, w, T - 0.006, 0.008)
        d = pocket(d, hyp(u + 0.690, v + 0.150) - 0.066, w, T - 0.03, 0.006)
        return pocket(d, rect(u, v + 0.318, 0.47, 0.022, 0.019), w, T - 0.008, 0.003)
    def face(p):
        u, v, w = lean(p, H)
        return rise(rect(u, v - 0.022, 0.500, 0.290, 0.02), w, 0.05, T + 0.0025, 0.002)
    def screen(p):
        u, v, w = lean(p, H)
        return rise(rect(u, v - 0.022, 0.470, 0.266, 0.003), w, 0.05, T + 0.0032, 0.0004)
    def shoulders(p):
        u, v, w = lean(p, H)
        return both(both(outline(u, v), ends(u, v) + 0.005), np.abs(w) - T + 0.022, 0.014)
    def keys(p):
        u, v, w = lean(p, H)
        q = [rise(hyp(u - a, v - b) - 0.044, w, 0.05, T + 0.018, 0.007) for a, b in FOUR]
        for k in range(4):
            a, b = turn(u + 0.670, v - 0.067, 90 * k)
            q.append(rise(both(rect(a, b - 0.073, 0.033, 0.042, 0.010), (np.abs(a) - (b - 0.010)) * 0.7071, 0.006), w, 0.05, T + 0.018, 0.007))
        return least(*q)
    def nub(p):
        u, v, w = lean(p, H)
        r = hyp(u + 0.690, v + 0.150)
        return both(r - 0.052, np.maximum(0.03 - w, w - T - 0.012 - 1.2 * r ** 2), 0.008)
    def small(p):
        u, v, w = lean(p, H)
        q = [rise(rect(u - x, v + 0.318, h, 0.016, 0.016), w, 0.05, T + 0.004, 0.004) for x, h in ((-0.405, 0.045), (-0.285, 0.020), (-0.195, 0.020), (0.120, 0.020), (0.195, 0.020), (0.295, 0.040), (0.400, 0.040))]
        return least(*q)
    black = "#0f0f12"
    return [("body", body, black, 0.10, 0), ("face", face, "#08080a", 0.05, 0), ("screen", screen, "#1c1f26", 0.05, 0), ("shoulders", shoulders, "#a7a9b0", 0.10, 0),
            ("keys", keys, "#1b1b1f", 0.15, 0), ("nub", nub, "#2c2c31", 0.6, 1), ("small", small, "#2a2a2f", 0.3, 0), ("holder", holder(body, 0.42, 0.17), "#141416", 0.45, 1)]
