from formen import *

BOUNDS, FACES = ((-1.75, 1.75), (-0.05, 1.1), (-1.5, 1.5)), 24000
SILVER = "#c9cbd0"
PRINTS = [("logo", "y", (0.34, -0.10), 1.35, 0.115, 1, {"color": SILVER})]

def parts():
    def roof(z):
        """Ein flacher Bogen, vorn am tiefsten."""
        return 0.97 - 0.155 * (z + 0.35) ** 2
    def lid(p):
        x, y, z = p
        d = both(both(np.abs(x) - 1.60, y - roof(z), 0.016), np.maximum(z - 1.33, -z - 1.33), 0.02)
        d = both(d, 0.30 - y, 0.012)
        # Rechts vorn der Schacht für die Laufwerksblende
        return cut(d, both(slab(x, 0.42, 1.66), both(1.22 - z, slab(y, 0.20, 0.555))), 0.004)
    def strip(p):
        x, y, z = p
        return both(both(slab(x, -1.602, 0.40), slab(y, 0.505, 0.530)), slab(z, 1.0, 1.334), 0.002)
    def chrome(p):
        x, y, z = p
        d = both(both(slab(x, 0.44, 1.60), slab(y, 0.375, 0.545)), slab(z, 1.0, 1.310), 0.008)
        return cut(d, both(rect(x - 1.02, y - 0.468, 0.50, 0.013, 0.013), 1.24 - z), 0.003)
    def under(p):
        x, y, z = p
        d = both(both(np.abs(x) - 1.57, slab(y, 0.06, 0.33)), np.maximum(z - 1.27 + 0.35 * np.maximum(0.33 - y, 0), -z - 1.30), 0.016)
        u, v = np.abs(np.mod(x, 0.05) - 0.025) - 0.019, np.abs(np.mod(y, 0.05) - 0.025) - 0.019
        zz = z + 0.35 * np.maximum(0.33 - y, 0)
        d = cut(d, both(both(np.maximum(u, v), rect(x + 0.60, y - 0.175, 0.85, 0.075, 0.0)), 1.24 - zz), 0.002)
        u = np.abs(np.mod(z, 0.05) - 0.025) - 0.019
        d = cut(d, both(both(np.maximum(u, v), rect(z + 0.05, y - 0.175, 1.0, 0.075, 0.0)), 1.54 - np.abs(x)), 0.002)
        for a in (0.62, 0.86, 1.10, 1.34):
            d = cut(d, both(rect(x - a, y - 0.245, 0.075, 0.018, 0.003), 1.20 - zz), 0.002)
        return d
    def ledge(p):
        x, y, z = p
        return both(both(slab(x, 0.42, 1.60), slab(y, 0.315, 0.372)), slab(z, 0.9, 1.345), 0.012)
    def lamps(k):
        def f(p):
            x, y, z = p
            return both(both(slab(x, 1.36 + k * 0.10, 1.40 + k * 0.10), slab(y, 0.3, 0.3745)), slab(z, 1.27, 1.282), 0.001)
        return f
    def feet(p):
        x, y, z = p
        return rise(rect(np.abs(x) - 1.35, np.abs(z) - 1.0, 0.10, 0.06, 0.04), y, 0, 0.08, 0.008)
    piano = "#0c0c0e"
    return [("lid", lid, piano, 0.07, 0), ("strip", strip, SILVER, 0.12, 0), ("chrome", chrome, SILVER, 0.14, 0), ("under", under, "#17171a", 0.45, 1),
            ("ledge", ledge, piano, 0.10, 0), ("red", lamps(0), "#c02a20", 0.2, 0), ("blue", lamps(1), "#2f6fd0", 0.2, 0), ("feet", feet, "#0a0a0b", 0.8, 0)]
