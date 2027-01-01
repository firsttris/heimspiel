"""Die Controller der PlayStation: ohne Sticks, mit Sticks und kabellos haben sie dasselbe Gehäuse."""
from _pad import *

T = 0.11
P = Pad(0.98, T)
BOUNDS, FAR = bounds(0.92, 1.14, 0.72), 0.025
X, Y, R = 0.450, 0.225, 0.243
REACH = 0.118
RING = {"triangle": (X, Y + REACH, "#3fae8f"), "circle": (X + REACH, Y, "#d5504f"), "cross": (X, Y - REACH, "#7f9bd8"), "square": (X - REACH, Y, "#cf83b2")}
PODS = (0.243, -0.055)
GRIP = outline(np.array([(0.655, 0.30), (0.705, 0.14), (0.738, -0.03), (0.765, -0.19), (0.778, -0.31), (0.762, -0.41), (0.712, -0.470), (0.640, -0.490), (0.570, -0.466), (0.515, -0.400), (0.462, -0.29), (0.405, -0.16), (0.345, -0.03), (0.320, 0.10), (0.400, 0.26), (0.540, 0.35)]))
def prints(ink, small, extra=()):
    """small: Höhe von SELECT und START."""
    return ([P.print("logo", 0.0, 0.318, 0.19, 0.042, color=ink)] + [P.print(k, x, y, 0.056, 0.056, symbol=k, color=c) for k, (x, y, c) in RING.items()]
            + [P.print("select", -0.115, small + 0.036, 0.082, 0.018, text="SELECT", color=ink), P.print("start", 0.115, small + 0.036, 0.070, 0.018, text="START", color=ink), *extra])
def parts(color, key, dark, sticks, small, rough=0.42, grain=0.4, home=False, analog=False):
    disc = lambda a, v: hyp(a - X, v - Y) - R
    def body(u, v, w):
        a = np.abs(u)
        # Zwei runde Platten, dazwischen etwas tiefer der Steg; die Griffe hängen darunter.
        d = plate(disc(a, v), w, T, 0.12, 0.022, 0.06)
        d = join(d, plate(rect(u, v - 0.232, 0.46, 0.152, 0.02), w, T - 0.022 - 0.025 * ss(0.32, 0.40, v) ** 2, 0.10, 0.028, 0.04), 0.006)
        drop = 0.030 + 0.085 * ss(0.10, -0.50, v) + 0.03 * ss(0.60, 0.78, a)
        d = join(d, plate(GRIP(a, v), w, T - drop, 0.20, 0.105, 0.11), 0.010)
        if sticks:
            pod = hyp(a - PODS[0], v - PODS[1])
            d = join(d, plate(pod - 0.158, w, T - 0.008, 0.11, 0.022, 0.03), 0.008)
        d = groove(d, w + 0.045, 0.003, 0.007)
        if sticks:
            d = cut(d, both(pod - 0.128 + 0.35 * np.maximum(T - w, 0), T - 0.085 - w), 0.006)
        # Um das Steuerkreuz und die Tasten läuft eine feine Linie.
        d = d + 0.0055 * np.exp(-(cross(a - X, v - Y, 0.182, 0.072, 0.016) / 0.0055) ** 2) * ss(T - 0.06, T - 0.03, w)
        for x, y, _ in RING.values():
            d = pocket(d, hyp(u - x, v - y) - 0.058, w, T - 0.05, 0.006)
        d = pocket(d, wedges(u, v) - 0.005, w, T - 0.05, 0.006)
        d = pocket(d, tiny(u, v) - 0.004, w, T - 0.07, 0.004)
        if home:
            d = pocket(d, hyp(u, v - 0.165) - 0.044, w, T - 0.06, 0.003)
        return d
    def wedges(u, v):
        out = np.full_like(u, 9.0)
        for q in range(4):
            a, b = turn(u + X, v - Y, 90 * q)
            out = np.minimum(out, poly(a, b, [(-0.036, 0.140), (0.036, 0.140), (0.036, 0.078), (0.0, 0.040), (-0.036, 0.078)]) - 0.009)
        return out
    def arrows(u, v, w):
        # Jede Taste steigt nach außen an.
        q = np.maximum(np.abs(u + X), np.abs(v - Y))
        return rise(wedges(u, v), w, T - 0.045, T + 0.016 + 0.10 * q, 0.010) * 0.97
    def tiny(u, v):
        """SELECT ist ein Rechteck, START ein Dreieck nach rechts."""
        x, y = u - 0.118, v - small
        d = least(rect(u + 0.115, y, 0.030, 0.016, 0.004), poly(x, y, [(-0.030, 0.019), (-0.030, -0.019), (0.034, 0.0)]) - 0.003)
        return least(d, rect(u, v - 0.135, 0.024, 0.014, 0.004)) if analog else d
    keys = lambda u, v, w: least(*[both(hyp(u - x, v - y) - 0.054, slab(w, T - 0.045, T + 0.026), 0.009) for x, y, _ in RING.values()])
    def shoulders(u, v, w):
        """Je Seite zwei Tasten hintereinander, die über die Platte ragen."""
        x = np.abs(u) - X + 0.010
        one = lambda lo, hi, out: both(both(poly(x, v, [(-0.135, 0.36), (-0.118, 0.475 + out), (-0.085, 0.515 + out), (0.085, 0.515 + out), (0.118, 0.475 + out), (0.135, 0.36)]) - 0.006, slab(w, lo, hi), 0.020), 0.36 - v)
        return least(one(-0.012, 0.066, 0.0), one(-0.125, -0.028, 0.008))
    solid = P.flat(body)
    out = [("body", solid, color, rough, grain), ("arrows", P.flat(arrows), dark, 0.38, 0), ("keys", P.flat(keys), key, 0.28, 0), ("shoulders", P.flat(shoulders), dark if sticks else color, rough, 0),
           ("small", P.flat(lambda u, v, w: rise(tiny(u, v), w, T - 0.065, T - 0.006, 0.004)), dark, 0.45, 0)]
    if sticks:
        out.append(("sticks", P.flat(lambda u, v, w: stick(np.abs(u), v, w)), "#232326", 0.62, 0))
    if home:
        out.append(("home", P.flat(lambda u, v, w: both(hyp(u, v - 0.165) - 0.040, slab(w, T - 0.055, T - 0.010 - 2 * hyp(u, v - 0.165) ** 2), 0.005)), "#3a3c42", 0.12, 0))
    return out + [P.holder(solid, 0.74, 0.18, 0.05)]
def stick(a, v, w):
    """Ein Pilz über einer Halbkugel, der Kopf gewölbt."""
    q = hyp(a - PODS[0], v - PODS[1])
    return least(lathe(*PODS, 0.104, 0.088, 0.36, 1.8)(a, v, w - T), both(hyp(q, w - T + 0.060) - 0.098, T - 0.10 - w))
