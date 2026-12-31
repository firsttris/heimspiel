from formen import *

H, T, CX, BACK, DEG = 1.34, 0.085, -0.22, -0.42, 20
BOUNDS, FACES = ((-1.65, 1.65), (-0.05, 1.5), (-1.45, 0.85)), 18000
def at(u, v):
    return (CX + u, *spot(u, v, T, H, DEG, 0.03, BACK)[1:])
GREY = "#8d9096"
PRINTS = [("logo", "z", at(-0.92, -0.40), 0.19, 0.050, 0, {"color": GREY}), ("a", "z", at(1.115, 0.0), 0.045, 0.045, 0, {"text": "A", "color": GREY}), ("b", "z", at(1.015, -0.10), 0.045, 0.045, 0, {"text": "B", "color": GREY}),
          ("x", "z", at(1.015, 0.10), 0.045, 0.045, 0, {"text": "X", "color": GREY}), ("y", "z", at(0.915, 0.0), 0.045, 0.045, 0, {"text": "Y", "color": GREY})]
FOUR = ((1.115, 0.0), (1.015, -0.10), (1.015, 0.10), (0.915, 0.0))

def parts():
    def pad(p):
        u, v, w = lean((p[0] - CX, p[1], p[2]), H, DEG, 0.03, BACK)
        return u, v, w
    def outline(u, v):
        return both(np.abs(u) - 1.275 + 0.03 * (v / 0.6) ** 2, np.abs(v) - 0.665 + 0.05 * (u / 1.27) ** 2, 0.24)
    def body(p):
        u, v, w = pad(p)
        d = both(outline(u, v), np.maximum(w - T, -w - 0.10), 0.05)
        d = pocket(d, rect(u, v - 0.01, 0.755, 0.475, 0.02), w, T - 0.03, 0.004)
        for s in (-1, 1):
            d = pocket(d, hyp(u - s * 1.015, v - 0.34) - 0.125, w, T - 0.045, 0.010)
        d = pocket(d, rect(u, v - 0.575, 0.26, 0.040, 0.040), w, T - 0.01, 0.003)
        for a, b in FOUR:
            d = pocket(d, hyp(u - a, v - b) - 0.052, w, T - 0.02, 0.003)
        return d
    def black(p):
        u, v, w = pad(p)
        d = rise(rect(u, v - 0.01, 0.750, 0.470, 0.016), w, 0.0, T + 0.0005, 0.003)
        return np.minimum(d, rise(rect(u, v - 0.575, 0.255, 0.035, 0.035), w, 0.0, T + 0.0005, 0.003))
    def screen(p):
        u, v, w = pad(p)
        return rise(rect(u, v - 0.01, 0.685, 0.388, 0.003), w, 0.0, T + 0.0025, 0.0005)
    def sticks(p):
        u, v, w = pad(p)
        r = hyp(np.abs(u) - 1.015, v - 0.34)
        cap = both(r - 0.085, slab(w, T + 0.05, T + 0.085 + 0.8 * r ** 2), 0.012)
        return least(cap, both(r - 0.055, slab(w, 0.0, T + 0.06)), rise(r - 0.118, w, 0.0, T - 0.030, 0.003))
    def keys(p):
        u, v, w = pad(p)
        q = [rise(hyp(u - a, v - b) - 0.047, w, 0.0, T + 0.022, 0.009) for a, b in FOUR]
        q += [rise(hyp(u - 1.03, v + b) - 0.026, w, 0.0, T + 0.012, 0.006) for b in (0.24, 0.34)]
        q += [rise(hyp(u, v + 0.565) - 0.042, w, 0.0, T + 0.010, 0.006), rise(hyp(u - 0.60, v + 0.565) - 0.022, w, 0.0, T + 0.008, 0.005)]
        return least(rise(cross(u + 1.015, v - 0.0, 0.105, 0.036, 0.010), w, 0.0, T + 0.026, 0.008), *q)
    def console(p):
        x, y, z = p[0] - 0.95, p[1], p[2] + 0.62
        d = both(rect(x, y - 0.255, 0.60, 0.225, 0.075), np.abs(z) - 0.78, 0.02)
        d = pocket(d, rect(x + 0.02, y - 0.355, 0.42, 0.014, 0.010), z, 0.70, 0.004)
        d = groove(d, np.where(z > 0.7, rect(x + 0.05, y - 0.19, 0.30, 0.080, 0.008), 1), 0.003, 0.008)
        return d
    white = "#e2e3e6"
    return [("body", body, white, 0.13, 0), ("black", black, "#101114", 0.10, 0), ("screen", screen, "#20242b", 0.05, 0), ("sticks", sticks, "#d3d5d9", 0.5, 0), ("keys", keys, "#d9dbde", 0.25, 0),
            ("console", console, white, 0.13, 0), ("holder", lambda p: cut(box(p, (CX - 0.62, CX + 0.62), (0, 0.075), (-BACK - 0.22, -BACK + 0.18), 0.018, 0.04), body(p) - 0.003, 0.004), "#c9ccd1", 0.35, 0)]
