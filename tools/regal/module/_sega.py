"""Mega Drive, Master System, 32X: schwarze Module mit Aufkleber."""
from formen import *

def sega(w, h, t, label, bow=0.0, shoulder=0.0, ribs=0, color="#1b1b1e", grip=0.0, lid=0.0):
    """w, h, t: halbe Maße; label: Mitte und halbe Maße; bow: Bogen oben; shoulder: Kerben an der Seite."""
    lx, ly, lw, lh = label
    def shell(p):
        x, y, z = p
        plan = both(rect(x, y, w, h, 0.030), y - h + bow * (x / w) ** 2, 0.03)
        if shoulder:
            plan = cut(plan, both(w - shoulder - np.abs(x), y + h * 0.42), 0.010)
        thick = t + lid * ss(h * 0.40, h * 0.62, y)
        d = both(plan, np.abs(z) - thick, 0.022)
        d = pocket(d, rect(x - lx, y - ly, lw + 0.008, lh + 0.008, 0.018), z, t - 0.006, 0.003)
        for i in range(ribs):
            d = groove(d, np.where((z > 0) & (np.abs(x) > lw + 0.035), y - ly + (i - (ribs - 1) / 2) * 0.052, 1), 0.010, 0.012)
        if grip:
            d = pocket(d, rect(x, y + h - 0.085, grip, 0.030, 0.012), z, t - 0.016, 0.006)
        d = groove(d, z + 0.012, 0.0025, 0.006)
        return cut(d, both(rect(x, z, w * 0.74, 0.045, 0.006), y + h - 0.07), 0.004)
    def board(p):
        x, y, z = p
        return both(rect(x, z, w * 0.70, 0.008, 0.002), slab(y, -h + 0.02, -h + 0.12))
    return [("shell", shell, color, 0.42, 1), ("board", board, "#2d5a36", 0.4, 0)]
