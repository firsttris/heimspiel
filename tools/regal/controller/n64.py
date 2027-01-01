"""Nach Maß: Die Umrisse sind in Bildpunkten von vorn angegeben, 765 davon sind eine Einheit."""
from _pad import *

H, T = 1.55, 0.12
P = Pad(H, T)
BOUNDS, FACES = bounds(0.92, 1.62, 0.8), 30000
FAR = 0.05
at = lambda x, y: ((x - 640) / 765, (647 - y) / 765)
mirrored = lambda pts: np.array([at(*p) for p in pts] + [(-at(*p)[0], at(*p)[1]) for p in reversed(pts) if p[0] != 640])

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

FACE = outline(mirrored([(640, 53), (720, 58), (800, 74), (858, 95), (877, 112), (886, 135), (897, 154), (950, 161), (1030, 174), (1105, 200), (1165, 240), (1203, 300), (1220, 370), (1222, 440), (1206, 510), (1160, 566), (1090, 600),
                         (1000, 616), (915, 630), (858, 660), (826, 710), (806, 800), (790, 900), (770, 1000), (745, 1100), (712, 1185), (680, 1225), (640, 1240)]))
GRIP = outline(np.array([at(*p) for p in [(1180, 400), (1222, 450), (1243, 560), (1252, 680), (1244, 790), (1222, 880), (1192, 950), (1155, 985), (1120, 978), (1088, 930), (1062, 850), (1040, 760), (1015, 690), (985, 640), (985, 560), (1060, 440)]]))
DISH, CROSS, START = at(647, 693), at(264, 418), at(646, 450)
B, A = at(878, 442), at(965, 528)
C = at(1056, 370)
YELLOW = [(at(1054, 300), 0), (at(1129, 372), 1), (at(1057, 440), 2), (at(983, 369), 3)]
PILL = at(643, 188)
PRINTS = [P.print("logo", *PILL, 0.27, 0.050, color="#5f5f63"), P.print("start", *START, 0.088, 0.030, text="START", color="#8c1a12"),
          P.print("a", A[0] - 0.002, A[1], 0.05, 0.062, text="A", color="#16307f"), P.print("b", B[0] - 0.002, B[1], 0.05, 0.062, text="B", color="#0f5a2b"), P.print("c", *C, 0.04, 0.052, text="C", color="#6a6a6e")]

def front(u, v):
    """Wie weit die Vorderseite vorsteht: Die Mitte ist oben höher als die Flügel, nach unten fällt der Griff ab."""
    a = np.abs(u)
    wing = ss(0.0, 0.026, a - 0.285 - 0.05 * np.maximum(v - 0.42, 0)) * ss(0.40, 0.64, v)
    return T - 0.085 * wing - 0.05 * ss(0.45, 0.8, a) ** 2 - 0.16 * ss(-0.15, -0.85, v) ** 2
def arrow(x, y, turned, r):
    """Dreieck, das nach oben (0), rechts, unten oder links zeigt."""
    x, y = turn(x, y, -90 * turned)
    return np.maximum(-y - 0.5 * r, 0.866 * np.abs(x) + 0.5 * y - 0.5 * r)
def line(u, v, a, b):
    k = np.clip(((u - a[0]) * (b[0] - a[0]) + (v - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2), 0, 1)
    return hyp(u - a[0] - k * (b[0] - a[0]), v - a[1] - k * (b[1] - a[1]))

def parts():
    def shell(u, v, w):
        a = np.abs(u)
        top = front(u, v)
        # Vorn eine knappe Rundung, hinten läuft das Gehäuse bauchig zu.
        q = FACE(u, v)
        face = both(both(q, (w - top) * 0.93, 0.045), -w - 0.17 - 0.05 * ss(0.2, -0.3, v) * ss(0.35, 0.1, a), 0.11)
        g = GRIP(a, v)
        drop = 0.05 + 0.05 * ss(0.1, -0.45, v)
        grip = both(both(g, (w - T + drop) * 0.96, 0.088), -w - 0.22, 0.10)
        return join(face, grip, 0.018)
    def body(u, v, w):
        d = shell(u, v, w)
        d = groove(d, w + 0.055 + 0.07 * ss(0.5, 0.72, np.abs(u)), 0.003, 0.007)
        x, y = u - CROSS[0], v - CROSS[1]
        d = cut(d, hyp(hyp(x, y), w - T - 0.86) - 0.875, 0.006)                 # flache Mulde unter dem Steuerkreuz
        d = pocket(d, cross(x, y, 0.143, 0.060, 0.012), w, T - 0.09, 0.006)
        d = cut(d, hyp(hyp(u - START[0], v - START[1]), w - T - 0.24) - 0.252, 0.004)
        for (x, y), r in [(START, 0.0625), (A, 0.0675), (B, 0.0675), *[(p, 0.0525) for p, _ in YELLOW]]:
            d = pocket(d, hyp(u - x, v - y) - r, w, T - 0.11, 0.003)
        ring_ = np.abs(hyp(u - C[0], v - C[1]) - 0.103) - 0.0032
        pill = np.abs(rect(u - PILL[0], v - PILL[1], 0.176, 0.041, 0.041)) - 0.0036
        top = front(u, v)
        d = cut(d, both(least(ring_, line(u, v, A, B) - 0.004, pill), top - 0.008 - w), 0.002)
        return pocket(d, hyp(u - DISH[0], v - DISH[1]) - 0.1685, w, T - 0.10, 0.003)
    def dish(u, v, w):
        x, y = u - DISH[0], v - DISH[1]
        q = hyp(x, y)
        d = both(q - 0.1655, (w - T - 0.022 + 0.16 * np.maximum(q - 0.085, 0) + 1.2 * np.maximum(q - 0.15, 0) ** 1.0 * 0.5) * 0.9, 0.006)
        d = both(d, T - 0.12 - w)
        # Achteck, das sich nach unten verengt
        return cut(d, both(hexa(x, y, 0.094 - 0.25 * np.maximum(T + 0.02 - w, 0)) * 0.95, T - 0.085 - w), 0.004)
    def stick(u, v, w):
        q = hyp(u - DISH[0], v - DISH[1])
        top = T + 0.145
        cap = rise(q - 0.076, w, top - 0.030, top, 0.011)
        rings = 0.0022 * np.cos(q * 2 * np.pi / 0.0145) * ss(0.071, 0.066, q)
        cap = cut(cap, both(q - 0.066, top - 0.006 - rings - w), 0.002)
        cap = cut(cap, both(q - 0.005, top - 0.03 - w))
        neck = rise(q - 0.024 - 0.035 * ss(top - 0.06, top - 0.025, w), w, T - 0.09, top - 0.02) * 0.8
        ball = hyp(q, w - T + 0.10) - 0.062
        return least(cap, neck, ball)
    def plus(u, v, w):
        x, y = u - CROSS[0], v - CROSS[1]
        q = hyp(x, y)
        d = rise(cross(x, y, 0.135, 0.053, 0.008), w, T - 0.085, T + 0.030 + 0.25 * q ** 2, 0.010) * 0.95
        d = cut(d, hyp(q, w - T - 0.085) - 0.062, 0.006)
        for k, (i, j) in enumerate(((0, 1), (1, 0), (0, -1), (-1, 0))):
            d = cut(d, both(arrow(x - i * 0.092, y - j * 0.092, k, 0.030), T + 0.026 + 0.25 * q ** 2 - w), 0.0012)
        return d
    def knob(x, y, r, up, mark=None):
        """Runder Knopf, oben ganz leicht gewölbt."""
        def f(u, v, w):
            q = hyp(u - x, v - y)
            top = T + up - 0.9 * q ** 2
            d = both(q - r, slab(w, T - 0.10, top), 0.009) * 0.97
            if mark is not None:
                d = cut(d, both(np.abs(arrow(u - x, v - y, mark, 0.029)) - 0.0026, top - 0.005 - w), 0.0015)
            return d
        return f
    def yellow(u, v, w):
        return least(*[knob(*p, 0.049, 0.034, k)(u, v, w) for p, k in YELLOW])
    def shoulders(u, v, w):
        a = np.abs(u)
        d = both(both(FACE(a, v) - 0.020, slab(w, -0.16, 0.012), 0.016), rect(a - 0.495, v - 0.55, 0.160, 0.20, 0.03), 0.010)
        return cut(d, FACE(a, v) + 0.02)
    solid = P.flat(body)
    return [("body", solid, "#88888b", 0.43, 0.45), ("dish", P.flat(dish), "#515155", 0.42, 0.3), ("stick", P.flat(stick), "#b4b4b6", 0.36, 0), ("shoulders", P.flat(shoulders), "#58585c", 0.42, 0.2),
            ("pad", P.flat(plus), "#545458", 0.40, 0.15), ("start", P.flat(knob(*START, 0.0585, 0.022)), "#c42a1c", 0.25, 0),
            ("a", P.flat(knob(*A, 0.0635, 0.036)), "#2344ae", 0.22, 0), ("b", P.flat(knob(*B, 0.0635, 0.036)), "#178542", 0.22, 0), ("c", P.flat(yellow), "#f0b211", 0.22, 0),
            P.holder(solid, 0.42, 0.2, 0.06)]
