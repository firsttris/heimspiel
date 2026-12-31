from formen import *

H, T = 0.74, 0.10
BOUNDS, FACES = ((-0.98, 0.98), (-0.05, 0.95), (-0.5, 0.4)), 18000
at = lambda u, v: spot(u, v, T, H)
PRINTS = [("logo", "z", at(-0.555, -0.262), 0.11, 0.028, 0, {"color": "#c9cbd0"}),
          ("tri", "z", at(0.70, 0.175), 0.05, 0.05, 0, {"symbol": "triangle", "color": "#46b39a"}), ("circ", "z", at(0.795, 0.080), 0.05, 0.05, 0, {"symbol": "circle", "color": "#c94f55"}),
          ("ex", "z", at(0.70, -0.015), 0.05, 0.05, 0, {"symbol": "cross", "color": "#6f8fd0"}), ("sq", "z", at(0.605, 0.080), 0.05, 0.05, 0, {"symbol": "square", "color": "#c07ab4"})]
FOUR = ((0.70, 0.175), (0.795, 0.080), (0.70, -0.015), (0.605, 0.080))

def outline(u, v):
    x = np.abs(u) - 0.48
    return np.where(x > 0, hyp(x, v * 0.985) - 0.37, np.abs(v) - 0.37)
def parts():
    def body(p):
        u, v, w = lean(p, H)
        d = both(outline(u, v), np.abs(w) - T, 0.03)
        d = groove(d, np.abs(w) - 0.045, 0.003, 0.006)
        d = pocket(d, hyp(u + 0.70, v - 0.080) - 0.150, w, T - 0.006, 0.008)
        d = pocket(d, hyp(u - 0.70, v - 0.080) - 0.150, w, T - 0.006, 0.008)
        d = pocket(d, hyp(u + 0.655, v + 0.155) - 0.066, w, T - 0.03, 0.006)
        return pocket(d, rect(u, v + 0.328, 0.40, 0.019, 0.019), w, T - 0.008, 0.003)
    def face(p):
        u, v, w = lean(p, H)
        return rise(rect(u, v - 0.012, 0.525, 0.295, 0.02), w, 0.05, T + 0.0025, 0.002)
    def screen(p):
        u, v, w = lean(p, H)
        return rise(rect(u, v - 0.012, 0.477, 0.270, 0.003), w, 0.05, T + 0.0032, 0.0004)
    def shoulders(p):
        u, v, w = lean(p, H)
        return both(both(outline(u, v) - 0.006, slab(np.abs(u), 0.47, 0.76)), both(np.abs(w) - 0.05, 0.20 - v), 0.01)
    def keys(p):
        u, v, w = lean(p, H)
        q = [rise(hyp(u - a, v - b) - 0.044, w, 0.05, T + 0.018, 0.007) for a, b in FOUR]
        for k in range(4):
            a, b = turn(u + 0.70, v - 0.080, 90 * k)
            q.append(rise(both(rect(a, b - 0.083, 0.036, 0.046, 0.010), (np.abs(a) - (b - 0.012)) * 0.7071, 0.006), w, 0.05, T + 0.018, 0.007))
        return least(*q)
    def nub(p):
        u, v, w = lean(p, H)
        r = hyp(u + 0.655, v + 0.155)
        return both(r - 0.052, np.maximum(0.03 - w, w - T - 0.012 - 1.2 * r ** 2), 0.008)
    def small(p):
        u, v, w = lean(p, H)
        q = [rise(rect(u - x, v + 0.328, 0.030, 0.013, 0.013), w, 0.05, T + 0.004, 0.004) for x in (-0.34, -0.22, -0.13, 0.0, 0.10, 0.21, 0.33)]
        return least(*q)
    black = "#0f0f12"
    return [("body", body, black, 0.10, 0), ("face", face, "#08080a", 0.05, 0), ("screen", screen, "#1c1f26", 0.05, 0), ("shoulders", shoulders, "#8e9097", 0.12, 0),
            ("keys", keys, "#1b1b1f", 0.15, 0), ("nub", nub, "#2c2c31", 0.6, 1), ("small", small, "#2a2a2f", 0.3, 0), ("holder", holder(body, 0.42, 0.17), "#141416", 0.45, 1)]
