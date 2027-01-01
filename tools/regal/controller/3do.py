"""3DO: zwei runde Kuppen, dazwischen ein flacher Steg, Knöpfe in warmem Grau."""
from _pad import *

T = 0.10
P = Pad(0.60, T)
BOUNDS, FACES, FAR = bounds(0.90, 0.84, 0.6), 30000, 0.03
INK = "#b9b8b4"
SHAPE = mirrored([(0, 0.372), (0.24, 0.358), (0.46, 0.312), (0.66, 0.205), (0.780, 0.04), (0.775, -0.12), (0.680, -0.240), (0.510, -0.292), (0.345, -0.262), (0.18, -0.212), (0, -0.196)])
X, Y = -0.478, 0.020
CAPS = ((0.365, -0.055), (0.478, 0.030), (0.600, 0.115))
PRINTS = [P.print("logo", 0.0, 0.245, 0.27, 0.050, color=INK), *[P.print(k, x - 0.060, y + 0.076, 0.032, 0.032, text=k.upper(), color=INK) for k, (x, y) in zip("abc", CAPS)]]

def parts():
    def body(u, v, w):
        a = np.abs(u)
        d = plate(SHAPE(u, v), w, T - 0.022, 0.12, 0.050, 0.09)
        d = join(d, plate(hyp(a - 0.490, v - 0.010) - 0.278, w, T, 0.05, 0.026, 0.03), 0.012)
        d = groove(d, w + 0.045, 0.003, 0.006)
        d = pocket(d, hyp(u - X, v - Y) - 0.172, w, T - 0.030, 0.005)
        for x, y in CAPS:
            d = pocket(d, hyp(u - x, v - y) - 0.062, w, T - 0.05, 0.004)
        return pocket(d, rect(a - 0.115, v - 0.055, 0.051, 0.022, 0.022), w, T - 0.06, 0.004)
    def ring(u, v, w):
        q = hyp(u - X, v - Y)
        return cut(rise(q - 0.168, w, T - 0.06, T - 0.008 - 0.35 * np.maximum(0.165 - q, 0), 0.004), q - 0.138, 0.004)
    def pad(u, v, w):
        x, y = u - X, v - Y
        q = hyp(x, y)
        d = both(q - 0.132, slab(w, T - 0.06, T + 0.002 + 0.25 * q ** 2), 0.008)
        plus = both(both(cross(x, y, 0.140, 0.046, 0.004), q - 0.130, 0.005), slab(w, T - 0.06, T + 0.020 + 0.45 * q ** 2), 0.006) * 0.95
        return cut(join(d, plus, 0.003), hyp(q, w - T - 0.036) - 0.022, 0.004)
    small = lambda u, v, w: rise(rect(np.abs(u) - 0.115, v - 0.055, 0.045, 0.017, 0.017), w, T - 0.07, T - 0.006, 0.006)
    def badge(u, v, w):
        return rise(both(rect(u, v + 0.075, 0.036, 0.062, 0.004), -rect(u, v + 0.075, 0.029, 0.055, 0.003)), w, T - 0.05, T - 0.0185, 0.0005)
    def shoulders(u, v, w):
        return both(both(SHAPE(u, v) - 0.008, slab(w, -0.055, 0.030), 0.012), both(slab(np.abs(u), 0.18, 0.54), 0.20 - v, 0.01), 0.008)
    solid, taupe = P.flat(body), "#8f8377"
    return [("body", solid, "#232426", 0.55, 0.5), ("ring", P.flat(ring), "#121214", 0.16, 0), ("pad", P.flat(pad), taupe, 0.40, 0), ("keys", P.flat(lambda u, v, w: least(*[dot(x, y, 0.058, T, 0.026, 0.010, -0.9)(u, v, w) for x, y in CAPS])), taupe, 0.34, 0),
            ("small", P.flat(small), taupe, 0.4, 0), ("badge", P.flat(badge), "#a9a8a4", 0.5, 0), ("shoulders", P.flat(shoulders), "#1b1c1e", 0.5, 0), P.holder(solid, 0.60, 0.18, 0.04)]
