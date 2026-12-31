"""Formen für die Konsolen als Abstandsfunktionen. Eine Einheit sind 10 cm, x nach rechts, y nach oben, z nach vorn."""
import numpy as np

hyp = np.hypot
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
def both(a, b, r=0.0):
    """Schnitt mit runder Kante."""
    if not r:
        return np.maximum(a, b)
    return np.minimum(np.maximum(a, b), -r) + hyp(np.maximum(a + r, 0), np.maximum(b + r, 0))
def cut(a, b, r=0.0):
    return both(a, -b, r)
def join(a, b, r=0.0):
    """Vereinigung mit Hohlkehle."""
    return -both(-a, -b, r)
def rect(x, y, w, h, r=0.0):
    """Rechteck mit halber Breite w und halber Höhe h."""
    qx, qy = np.abs(x) - w + r, np.abs(y) - h + r
    return hyp(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
def slab(v, a, b):
    return np.maximum(a - v, v - b)
def box(p, x, y, z, r=0.0, corner=None):
    """Kasten von..bis; corner: Radius der Ecken von oben gesehen."""
    mid, half = lambda q: (q[0] + q[1]) / 2, lambda q: (q[1] - q[0]) / 2
    return both(rect(p[0] - mid(x), p[2] - mid(z), half(x), half(z), max(r, corner or r)), slab(p[1], *y), r)
def groove(d, q, w, deep):
    """Fuge entlang q = 0."""
    return cut(d, both(np.abs(q) - w, -d - deep), 0.002)
def hexa(x, y, r):
    """Regelmäßiges Achteck."""
    x, y = np.abs(x), np.abs(y)
    return np.maximum(np.maximum(x, y), (x + y) * 0.7071) - r
def tube(p, a, b, r):
    """Stab mit runden Enden von a nach b."""
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    k = np.clip(sum((p[i] - a[i]) * ab[i] for i in range(3)) / (ab @ ab), 0, 1)
    return np.sqrt(sum((p[i] - a[i] - k * ab[i]) ** 2 for i in range(3))) - r
def turn(a, b, deg):
    """Dreht zwei Achsen."""
    c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg))
    return a * c + b * s, b * c - a * s
def lean(p, height, deg=12, up=0.03, back=0.0):
    """Für Handhelds, die aufrecht stehen: Punkt im Gerät (rechts, hoch ab der Mitte, aus der Vorderseite heraus)."""
    x, y, z = p
    v, w = turn(y - up, -(z + back), deg)
    return x, v - height / 2, -w
def least(*d):
    return np.minimum.reduce(d)
def rise(q, w, a, b, r=0.0):
    """Zieht einen Umriss von a nach b hoch."""
    return both(q, slab(w, a, b), r)
def pocket(d, q, w, floor, r=0.0):
    """Vertiefung in der Vorderseite, bis hinunter auf floor."""
    return cut(d, both(q, floor - w), r)
def cross(x, y, a, b, r=0.01):
    """Steuerkreuz: Arme von halber Länge a und halber Breite b."""
    return np.minimum(rect(x, y, a, b, r), rect(x, y, b, a, r))
def holder(device, w, d=0.17, h=0.085):
    """Schmaler Halter, in dem ein Handheld steht."""
    return lambda p: cut(box(p, (-w, w), (0, h), (-d, d), 0.018, 0.04), device(p) - 0.003, 0.004)
def spot(u, v, w, height, deg=12, up=0.03, back=0.0):
    """Wo ein Punkt des Geräts von vorn gesehen steht; für Aufdrucke auf schrägen Handhelds."""
    c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg))
    return u, up + (v + height / 2) * c + w * s
def poly(x, y, pts):
    """Beliebiges Vieleck."""
    n = len(pts)
    d = np.full_like(x, 1e9)
    inside = np.zeros(np.shape(x), bool)
    for i in range(n):
        (ax, ay), (bx, by) = pts[i], pts[i - 1]
        ex, ey, wx, wy = bx - ax, by - ay, x - ax, y - ay
        k = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1)
        d = np.minimum(d, (wx - ex * k) ** 2 + (wy - ey * k) ** 2)
        a, b = y >= ay, y >= by
        inside ^= (a != b) & ((ex * wy > ey * wx) == (by > ay))
    return np.where(inside, -1, 1) * np.sqrt(d)
def ring(q, w):
    """Schmaler Streifen entlang eines Umrisses."""
    return np.abs(q) - w
def well(x0, z0, floor, r):
    """Grund eines Laufwerks von oben: ein Teller mit dem Dorn für die Scheibe."""
    def f(p):
        x, y, z = p
        q = hyp(x - x0, z - z0)
        d = both(q - r - 0.02, slab(y, floor - 0.06, floor + 0.012), 0.004)
        d = cut(d, both(q - r, floor - 0.012 - y), 0.004)
        return least(d, both(q - 0.17, slab(y, floor - 0.03, floor + 0.012), 0.006), both(q - 0.065, slab(y, floor - 0.03, floor + 0.05), 0.012))
    return f
def drawer(x, y, z, at, r=0.61):
    """Schublade mit runder Mulde; at: Mitte der Scheibe von oben gesehen."""
    def f(p):
        d = both(both(slab(p[0], *x), slab(p[2], *z), 0.02), slab(p[1], *y), 0.006)
        q = hyp(p[0] - at[0], p[2] - at[1])
        d = cut(d, both(q - r, y[1] - 0.016 - p[1]), 0.004)
        return cut(d, q - 0.12, 0.004)
    return f
