"""Was alle Controller gemeinsam haben. u nach rechts, v nach oben, w aus der Vorderseite heraus; sie lehnen in einem schmalen Halter."""
from formen import *

DEG = 24
class Pad:
    """h: Höhe des Controllers, t: wie weit seine Vorderseite vor der Mitte liegt."""
    def __init__(self, h, t):
        self.h, self.t = h, t
    def at(self, u, v, w=None):
        return spot(u, v, self.t if w is None else w, self.h, DEG)
    def flat(self, f):
        """Aus einer Funktion von (u, v, w) eine von Punkten im Raum."""
        return lambda p: f(*lean(p, self.h, DEG))
    def knobs(self, spots, r, up=0.028, soft=0.012, deep=0.05):
        return self.flat(lambda u, v, w: least(*[rise(hyp(u - x, v - y) - r, w, self.t - deep, self.t + up, soft) for x, y in spots]))
    def pills(self, spots, a, b, deg=0, up=0.014, soft=0.006):
        def f(u, v, w):
            q = [turn(u - x, v - y, deg) for x, y in spots]
            return least(*[rise(rect(x, y, a, b, min(a, b)), w, self.t - 0.05, self.t + up, soft) for x, y in q])
        return self.flat(f)
    def cross(self, x, y, a=0.105, b=0.037, up=0.032):
        def f(u, v, w):
            q = hyp(u - x, v - y)
            return cut(rise(cross(u - x, v - y, a, b, 0.012), w, self.t - 0.05, self.t + up + 0.10 * q ** 2, 0.008), q - 0.02 + 0.5 * np.maximum(self.t + up - 0.006 - w, 0), 0.004)
        return self.flat(f)
    def stick(self, x, y, r=0.10, up=0.13):
        """Ein Stick mit Mulde und Rand; er steht in seinem Trichter."""
        def f(u, v, w):
            q = hyp(u - x, v - y)
            top = self.t + up
            cap = rise(q - r, w, top - 0.045, top, 0.018)
            cap = cut(cap, hyp(q, w - top - 0.19) - 0.20, 0.006)
            dome = np.sqrt(q ** 2 + (w - self.t + 0.03) ** 2) - r * 0.92
            return least(cap, rise(q - r * 0.45, w, self.t - 0.05, top - 0.03), both(dome, self.t - 0.05 - w))
        return self.flat(f)
    def print(self, name, u, v, w, h, **ink):
        return (name, "z", self.at(u, v), w, h, 0, ink)
    def holder(self, body, w, d=0.2, back=0.0, h=0.085):
        f = body
        return ("holder", lambda p: cut(box(p, (-w, w), (0, h), (-d - back, d - back), 0.018, 0.04), f(p) - 0.003, 0.004), "#141416", 0.45, 1)

def horn(u, v, w, a, b, ra, rb):
    """Griff: von a nach b laufend dünner."""
    q = (u, v, w)
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    k = np.clip(sum((q[i] - a[i]) * ab[i] for i in range(3)) / (ab @ ab), 0, 1)
    return (np.sqrt(sum((q[i] - a[i] - k * ab[i]) ** 2 for i in range(3))) - ra - (rb - ra) * k) * 0.95
def twin(f):
    """Links und rechts gleich."""
    return lambda u, v, w: f(np.abs(u), v, w)
def pillow(q, w, back, front, r):
    return both(q, slab(w, -back, front), r)
def bounds(w, h, d=0.55):
    return ((-w, w), (-0.06, h), (-d - 0.25, d))
