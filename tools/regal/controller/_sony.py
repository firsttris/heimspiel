"""Die Controller der PlayStation: ohne Sticks, mit Sticks und kabellos sind sie fast gleich."""
from _pad import *

P = Pad(0.98, 0.11)
BOUNDS = bounds(0.92, 1.10, 0.7)
X, Y = 0.50, 0.235
RING = {"triangle": (X, Y + 0.115, "#3fae8f"), "circle": (X + 0.115, Y, "#d5504f"), "cross": (X, Y - 0.115, "#7f9bd8"), "square": (X - 0.115, Y, "#cf83b2")}
def prints(ink, logo=(0.0, 0.33, 0.20, 0.05)):
    return [P.print("logo", *logo, color=ink)] + [P.print(k, x, y, 0.052, 0.052, symbol=k, color=c) for k, (x, y, c) in RING.items()]
def parts(color, key, dark, sticks, rough=0.42, home=False):
    t = P.t
    def outline(u, v):
        return join(hyp(np.abs(u) - X, v - Y) - 0.262, rect(u, v - Y + 0.015, X, 0.165), 0.07)
    def body(u, v, w):
        a = np.abs(u)
        d = pillow(outline(u, v), w, t - 0.01, t, 0.06)
        d = join(d, horn(a, v, w, (0.545, 0.17, -0.05), (0.675, -0.395, -0.10), 0.155, 0.095), 0.07)
        d = both(d, w - t, 0.03)
        if sticks:
            d = join(d, pillow(hyp(a - 0.255, v + 0.055) - 0.155, w, t - 0.02, t - 0.005, 0.05), 0.04)
        d = groove(d, w + 0.04, 0.003, 0.006)
        d = pocket(d, np.abs(hyp(a - X, v - Y) - 0.205) - 0.004, w, t - 0.006, 0.002)
        if sticks:
            d = pocket(d, hyp(a - 0.255, v + 0.055) - 0.125, w, t - 0.03, 0.012)
        return d
    def arrows(u, v, w):
        out = np.full_like(u, 9.0)
        for q in range(4):
            a, b = turn(u + X, v - Y, 90 * q)
            out = np.minimum(out, poly(a, b, [(-0.028, 0.155), (0.028, 0.155), (0.028, 0.080), (0.0, 0.046), (-0.028, 0.080)]) - 0.010)
        return rise(out, w, t - 0.05, t + 0.022, 0.008)
    shoulders = lambda u, v, w: least(*[both(both(rect(np.abs(u) - X, v - 0.462, 0.122, 0.06, 0.05), slab(w, lo, hi), 0.022), 0.4 - v) for lo, hi in ((-0.10, -0.022), (-0.004, 0.068))])
    solid = P.flat(body)
    out = [("body", solid, color, rough, 0.4 if rough > 0.3 else 0), ("arrows", P.flat(arrows), dark, 0.42, 0), ("keys", P.knobs([(x, y) for x, y, _ in RING.values()], 0.055, 0.024), key, 0.3, 0), ("shoulders", P.flat(shoulders), dark, 0.42, 0),
           ("small", P.pills(((-0.105, Y - 0.02), (0.105, Y - 0.02)), 0.036, 0.018, 0, 0.012), dark, 0.5, 0)]
    if sticks:
        out.append(("sticks", P.flat(lambda u, v, w: least(*[STICK(k)(u, v, w) for k in (-1, 1)])), "#1a1a1c", 0.65, 0))
    if home:
        out.append(("home", P.knobs(((0, 0.13),), 0.040, 0.014, 0.006), "#8a8d96", 0.2, 0))
    return out + [P.holder(solid, 0.72, 0.18, 0.05)]
def STICK(k):
    def f(u, v, w):
        q = hyp(u - k * 0.255, v + 0.055)
        top = P.t + 0.085
        cap = cut(rise(q - 0.092, w, top - 0.04, top, 0.016), hyp(q, w - top + 0.004 - 0.30) - 0.30, 0.006)
        return least(cap, both(np.sqrt(q ** 2 + (w - P.t + 0.03) ** 2) - 0.085, P.t - 0.05 - w))
    return f
