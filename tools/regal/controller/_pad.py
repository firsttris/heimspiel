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
def outline(pts, step=0.004, pad=0.5):
    """Runder Umriss durch die Punkte; der Abstand dazu steht in einem Raster und wird weich abgelesen."""
    k = np.linspace(0, 1, 10, endpoint=False)[:, None]
    a, b, c, d = (np.roll(pts, s, 0)[:, None] for s in (1, 0, -1, -2))
    line = (0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k ** 2 + (3 * b - a - 3 * c + d) * k ** 3)).reshape(-1, 2)
    lo, hi = pts.min(0) - pad, pts.max(0) + pad
    n = np.ceil((hi - lo) / step).astype(int) + 1
    x, y = np.meshgrid(lo[0] + np.arange(n[0]) * step, lo[1] + np.arange(n[1]) * step, indexing="ij")
    grid = poly(x.ravel(), y.ravel(), [tuple(p) for p in line]).reshape(n)
    def f(u, v):
        p = np.clip((u - lo[0]) / step, 1, n[0] - 3), np.clip((v - lo[1]) / step, 1, n[1] - 3)
        i = [np.rint(q).astype(int) for q in p]
        w = [(0.5 * (0.5 - r) ** 2, 0.75 - r ** 2, 0.5 * (0.5 + r) ** 2) for r in (p[0] - i[0], p[1] - i[1])]
        return sum(w[0][a] * w[1][b] * grid[i[0] + a - 1, i[1] + b - 1] for a in range(3) for b in range(3))
    return f
def arrow(x, y, turned, r):
    """Dreieck, das nach oben (0), rechts, unten oder links zeigt."""
    x, y = turn(x, y, -90 * turned)
    return np.maximum(-y - 0.5 * r, 0.866 * np.abs(x) + 0.5 * y - 0.5 * r)
def line(u, v, a, b):
    k = np.clip(((u - a[0]) * (b[0] - a[0]) + (v - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2), 0, 1)
    return hyp(u - a[0] - k * (b[0] - a[0]), v - a[1] - k * (b[1] - a[1]))
def plate(q, w, top, back, front=0.035, rear=0.09):
    """Gehäuseteil mit Umriss q: vorn knapp gerundet, hinten bauchig. `top` darf über die Fläche hinweg wechseln."""
    return both(both(q, (w - top) * 0.95, front), -w - back, rear)
def lathe(x, y, r, up, neck=0.5, bulge=0.0, rings=False):
    """Kopf eines Sticks samt Hals, als Funktion von (u, v, w) über der Höhe 0. bulge: über 0 gewölbt, darunter mit Mulde."""
    def f(u, v, w):
        q = hyp(u - x, v - y)
        top = up - bulge * q ** 2
        cap = both(q - r, slab(w, up - 0.030 - 0.35 * r * ss(r, 0.3 * r, q), top), 0.014) * 0.9
        if rings:
            wave = 0.0022 * np.cos(q * 2 * np.pi / 0.018) * ss(r * 0.85, r * 0.78, q)
            cap = cut(cap, both(q - r * 0.8, top - 0.006 - wave - w), 0.002)
        return least(cap, both(q - r * neck - 0.3 * np.maximum(up - 0.05 - w, 0) * 0.5, slab(w, -0.10, up - 0.025)) * 0.9)
    return f
def mirrored(pts):
    """Umriss aus seiner rechten Hälfte, von oben Mitte bis unten Mitte."""
    return outline(np.array(pts + [(-x, y) for x, y in pts[-2:0:-1]]))
def dot(x, y, r, t, up, soft=0.011, dome=1.0):
    """Runder Knopf, gewölbt (dome > 0) oder mit Mulde."""
    return lambda u, v, w: both(hyp(u - x, v - y) - r, slab(w, t - 0.07, t + up - dome * hyp(u - x, v - y) ** 2), soft) * 0.96
