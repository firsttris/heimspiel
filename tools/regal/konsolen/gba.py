from formen import *

H, T = 0.82, 0.115
BOUNDS, FACES = ((-0.85, 0.85), (-0.05, 1.0), (-0.5, 0.4)), 18000
at = lambda u, v: spot(u, v, T, H)
PRINTS = [("logo", "z", at(0.0, -0.272), 0.42, 0.050, 0, {"color": "#c9c6e6"}),
          ("a", "z", at(0.632, 0.005), 0.035, 0.035, 0, {"text": "A", "color": "#c9c6e6"}), ("b", "z", at(0.497, -0.045), 0.035, 0.035, 0, {"text": "B", "color": "#c9c6e6"}),
          ("start", "z", at(-0.432, -0.105), 0.07, 0.022, 0, {"text": "START", "color": "#c9c6e6"}), ("select", "z", at(-0.427, -0.185), 0.08, 0.022, 0, {"text": "SELECT", "color": "#c9c6e6"})]

def outline(u, v):
    """Oben Schultern, unten zu einem Bogen zusammenlaufend."""
    top = v - 0.395 + 0.05 * ss(0.50, 0.72, np.abs(u))
    low = -v - 0.385 + 0.10 * ss(0.38, 0.70, np.abs(u))
    side = np.abs(u) - 0.722 + 0.035 * ss(0.05, -0.40, v) + 0.02 * ss(0.2, 0.4, v)
    return both(both(top, low, 0.05), side, 0.15)
def glass(u, v):
    w = 0.405 - 0.045 * ss(-0.05, -0.35, v)
    return both(rect(u, v - 0.045, w, 0.30, 0.05), -(v + 0.215) - 0.02 * np.cos(u * 4), 0.02)
def parts():
    def body(p):
        u, v, w = lean(p, H)
        # Die Griffe sind etwas dicker als die Mitte.
        t = T + 0.012 * ss(0.42, 0.62, np.abs(u))
        d = both(outline(u, v), np.maximum(w - t, -w - T * 0.85), 0.05)
        d = groove(d, w + 0.01, 0.004, 0.008)
        d = pocket(d, glass(u, v) - 0.006, w, T - 0.04, 0.008)
        d = pocket(d, hyp(u + 0.565, v - 0.075) - 0.115, w, T + 0.002, 0.008)
        a, b = turn(u - 0.565, v - 0.055, 20)
        d = pocket(d, rect(a, b, 0.135, 0.064, 0.064), w, T + 0.002, 0.006)
        for y in (-0.105, -0.185):
            d = pocket(d, hyp(u + 0.515, v - y) - 0.026, w, T - 0.002, 0.003)
        a, b = turn(u - 0.565, v + 0.215, 0)
        return pocket(d, both(np.abs(np.mod(b, 0.032) - 0.016) - 0.007, rect(a, b, 0.075 , 0.080, 0.0)), w, T - 0.04, 0.003)
    def shoulders(p):
        u, v, w = lean(p, H)
        return both(both(outline(u, v) - 0.008, slab(np.abs(u), 0.47, 0.76)), both(slab(w, -0.07, 0.04), 0.27 - v), 0.012)
    def face(p):
        u, v, w = lean(p, H)
        return rise(glass(u, v), w, 0.03, T - 0.002, 0.008)
    def screen(p):
        u, v, w = lean(p, H)
        return rise(rect(u, v - 0.062, 0.306, 0.204, 0.004), w, 0.03, T - 0.0005, 0.001)
    def pad(p):
        u, v, w = lean(p, H)
        return rise(cross(u + 0.565, v - 0.075, 0.090, 0.031, 0.012), w, 0.05, T + 0.030, 0.008)
    def ab(p):
        u, v, w = lean(p, H)
        return least(*[rise(hyp(u - x, v - y) - 0.046, w, 0.05, T + 0.028, 0.010) for x, y in ((0.632, 0.080), (0.497, 0.030))])
    def small(p):
        u, v, w = lean(p, H)
        return least(*[rise(hyp(u + 0.515, v - y) - 0.021, w, 0.05, T + 0.010, 0.005) for y in (-0.105, -0.185)])
    def lamp(p):
        u, v, w = lean(p, H)
        return rise(rect(u - 0.60, v - 0.215, 0.026, 0.008, 0.008), w, 0.05, T + 0.0145, 0.002)
    violet = "#50459c"
    return [("body", body, violet, 0.38, 1), ("shoulders", shoulders, "#9d9cab", 0.4, 0), ("face", face, "#1d1d24", 0.10, 0), ("screen", screen, "#3b4048", 0.10, 0),
            ("pad", pad, "#b7b6c2", 0.4, 0), ("ab", ab, "#b7b6c2", 0.35, 0), ("small", small, "#b7b6c2", 0.6, 0), ("lamp", lamp, "#54b04a", 0.2, 0), ("holder", holder(body, 0.42, 0.18), "#141416", 0.45, 1)]
