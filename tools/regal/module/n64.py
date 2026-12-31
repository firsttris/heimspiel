from formen import *

BOUNDS, FACES = ((-0.65, 0.65), (-0.45, 0.45), (-0.14, 0.14)), 14000
PRINTS = [("label", "z", (0.0, -0.010), 0.80, 0.48, 0, {"color": "#ffffff"})]

def parts():
    def outline(x, y):
        """Oben ein flacher Bogen, unten an den Seiten schmaler."""
        top = y - 0.375 + 0.16 * (x / 0.58) ** 2
        d = both(both(np.abs(x) - 0.58, -0.375 - y), top, 0.045)
        return cut(d, both(0.545 - np.abs(x), y + 0.20), 0.012)
    def shell(p):
        x, y, z = p
        d = both(outline(x, y), np.abs(z) - 0.092 - 0.012 * ss(0.6, 0.0, np.abs(x)), 0.022)
        d = pocket(d, rect(x, y + 0.010, 0.412, 0.252, 0.025), z, 0.090, 0.004)
        d = groove(d, np.where(z > 0, np.abs(x) - 0.475, 1), 0.004, 0.008)
        d = groove(d, z + 0.012, 0.0025, 0.006)
        # Unten die Öffnung für die Kontakte
        return cut(d, both(rect(x, z, 0.44, 0.045, 0.01), y + 0.31), 0.004)
    def board(p):
        x, y, z = p
        return both(rect(x, z, 0.40, 0.008, 0.002), slab(y, -0.36, -0.25))
    return [("shell", shell, "#77787c", 0.5, 1), ("board", board, "#2d5a36", 0.4, 0)]
