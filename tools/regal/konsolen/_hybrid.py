"""Switch und Switch 2: ein Bildschirm mit zwei Controllern an den Seiten."""
from formen import *

DEG = 12
def spots(W, H, T):
    at = lambda u, v: spot(u, v, T + 0.012, H, DEG)
    a, b = W - 0.165, 0.10 * H
    k = 0.082
    ink = "#c9cbd0"
    return [("a", "z", at(a + k, b), 0.034, 0.034, 0, {"text": "A", "color": ink}), ("b", "z", at(a, b - k), 0.034, 0.034, 0, {"text": "B", "color": ink}),
            ("x", "z", at(a, b + k), 0.034, 0.034, 0, {"text": "X", "color": ink}), ("y", "z", at(a - k, b), 0.034, 0.034, 0, {"text": "Y", "color": ink})]
def hybrid(W, H, T, left, right, tablet, accent=None):
    """W: halbe Breite, H: Höhe, T: halbe Dicke."""
    INNER = W - 0.33                                  # bis hier reicht der Bildschirmteil
    pad = lambda p: lean(p, H, DEG)
    outline = lambda u, v: rect(u, v, W, H / 2, 0.24)
    CU = W - 0.165
    stick = lambda u, v: np.where(u < 0, hyp(u + CU, v - 0.22 * H), hyp(u - CU, v + 0.15 * H))
    def side(s):
        def f(p):
            u, v, w = pad(p)
            d = both(both(outline(u, v), INNER + 0.003 - s * u, 0.006), np.maximum(w - T - 0.006, -w - T - 0.02), 0.022)
            d = pocket(d, stick(u, v) - 0.095, w, T - 0.02, 0.008)
            y = (-0.10 if s < 0 else 0.10) * H
            for a, b in ((0.082, 0), (-0.082, 0), (0, 0.082), (0, -0.082)):
                d = pocket(d, hyp(u - s * CU - a, v - y - b) - 0.040, w, T - 0.01, 0.003)
            return d
        return f
    def middle(p):
        u, v, w = pad(p)
        d = rise(rect(u, v, INNER, H / 2, 0.014), w, -T, T, 0.010)
        for a in (-0.5, 0.5):
            d = pocket(d, rect(u - a * INNER, v + H / 2 - 0.035, 0.05, 0.007, 0.007), w, T - 0.02, 0.002)
        return d
    def glass(p):
        u, v, w = pad(p)
        return rise(rect(u, v, INNER - 0.022, H / 2 - 0.022, 0.02), w, 0.0, T + 0.002, 0.002)
    def screen(p):
        u, v, w = pad(p)
        h = H / 2 - 0.095
        return rise(rect(u, v + 0.005, min(h * 16 / 9, INNER - 0.045), h, 0.003), w, 0.0, T + 0.0045, 0.0005)
    def sticks(p):
        u, v, w = pad(p)
        r = stick(u, v)
        cap = both(r - 0.070, slab(w, T + 0.05, T + 0.085 + 1.0 * r ** 2), 0.010)
        return least(cap, both(r - 0.045, slab(w, 0.0, T + 0.06)), rise(r - 0.088, w, 0.0, T - 0.012, 0.003))
    def ring_(s):
        def f(p):
            u, v, w = pad(p)
            r = np.where(s * u > 0, stick(u, v), 9.0)
            return rise(ring(r - 0.090, 0.0055), w, 0.0, T + 0.0075, 0.002)
        return f
    def keys(p):
        u, v, w = pad(p)
        q = []
        for s in (-1, 1):
            y = (-0.10 if s < 0 else 0.10) * H
            q += [rise(hyp(u - s * CU - a, v - y - b) - 0.035, w, 0.0, T + 0.020, 0.006) for a, b in ((0.082, 0), (-0.082, 0), (0, 0.082), (0, -0.082))]
        q += [rise(rect(u + INNER + 0.075, v - 0.41 * H, 0.026, 0.007, 0.002), w, 0.0, T + 0.014, 0.002), rise(cross(u - INNER - 0.075, v - 0.41 * H, 0.026, 0.008, 0.002), w, 0.0, T + 0.014, 0.002),
              rise(rect(u + CU - 0.04, v + 0.33 * H, 0.026, 0.026, 0.005), w, 0.0, T + 0.014, 0.003), rise(hyp(u - CU + 0.04, v + 0.33 * H) - 0.030, w, 0.0, T + 0.014, 0.003)]
        return least(*q)
    def shoulders(p):
        u, v, w = pad(p)
        return both(both(outline(u, v) - 0.010, INNER + 0.05 - np.abs(u)), both(slab(w, -T - 0.005, T - 0.03), 0.28 * H - v), 0.008)
    base = lambda p: least(side(-1)(p), side(1)(p), middle(p))
    out = [("left", side(-1), left, 0.42, 1), ("right", side(1), right, 0.42, 1), ("middle", middle, tablet, 0.42, 1), ("glass", glass, "#0d0e10", 0.10, 0), ("screen", screen, "#1d2128", 0.05, 0),
           ("sticks", sticks, "#1a1b1e", 0.6, 0), ("keys", keys, "#1a1b1e", 0.35, 0), ("shoulders", shoulders, "#1a1b1e", 0.35, 0), ("holder", holder(base, 0.60, 0.16), "#141416", 0.45, 1)]
    if accent:
        out += [("ringL", ring_(-1), accent[0], 0.35, 0), ("ringR", ring_(1), accent[1], 0.35, 0)]
    return out
