from formen import *

BOUNDS, FACES = ((-1.4, 1.4), (-0.05, 1.0), (-1.1, 1.15)), 22000
PRINTS = [("logo", "z", (-0.93, 0.735), 0.40, 0.075, 0, {"color": "#b3211c"}), ("power", "z", (-0.99, 0.262), 0.11, 0.028, 0, {"text": "POWER", "color": "#a9231e"}), ("reset", "z", (-0.71, 0.262), 0.11, 0.028, 0, {"text": "RESET", "color": "#a9231e"})]

def plan(x, y):
    return rect(x + 0.42, y - 0.665, 0.80, 0.160, 0.012)
# Die Klappe liegt vorn auf und reicht oben ein Stück nach hinten; dahinter der Schacht für das Modul.
MOVE = {"pivot": (0, 0.83, 0.62), "turn": -58, "split": ("upper",),
        "lid": lambda p: least(both(plan(p[0], p[1]) + 0.004, 0.90 - p[2]), both(np.abs(p[0] + 0.42) - 0.796, np.maximum(0.61 - p[2], 0.80 - p[1]))),
        "bay": lambda p: least(both(rect(p[0] + 0.42, p[1] - 0.665, 0.795, 0.155, 0.01), -0.62 - p[2]), both(np.abs(p[0] + 0.42) - 0.80, np.maximum(0.60 - p[2], 0.66 - p[1])))}

def parts():
    A, B = 0.44, 0.78                                  # der schwarze Streifen
    def upper(p):
        x, y, z = p
        plan = rect(x, z, 1.28, 1.0, 0.02)
        d = both(both(plan, slab(y, 0.40, 0.88), 0.012), 0.35 * (y - 0.88) + 0.94 * (z - 0.985), 0.01)
        d = cut(d, np.maximum(slab(x, A, B), np.minimum(0.855 - y, 0.955 - 0.35 * np.maximum(y - 0.62, 0) - z)), 0.003)
        # Klappe
        q = rect(x + 0.42, y - 0.665, 0.80, 0.160, 0.012)
        d = groove(d, np.where(z > 0.8, q, 1), 0.006, 0.014)
        return groove(d, np.where((y > 0.8) & (np.abs(x + 0.42) < 0.82), np.abs(z - 0.60), 1), 0.005, 0.012)
    def ribs(p):
        x, y, z = p
        d = both(slab(x, A + 0.006, B - 0.006), both(slab(z, -0.985, 0.42), slab(y, 0.7, 0.872)), 0.004)
        return cut(d, both(np.abs(np.mod(z, 0.062) - 0.031) - 0.012, 0.835 - y), 0.004)
    def strip(p):
        x, y, z = p
        d = both(slab(x, A + 0.004, B - 0.004), both(slab(z, 0.42, 0.968 - 0.35 * np.maximum(y - 0.62, 0)), slab(y, 0.42, 0.868)), 0.006)
        low = both(slab(x, A + 0.004, B - 0.004), both(slab(y, 0.075, 0.43), z - 0.973 + 0.42 * np.maximum(0.40 - y, 0)), 0.005)
        low = both(low, 0.5 - z)
        d = np.minimum(d, low)
        return groove(d, np.where(z > 0.3, y - 0.42, 1), 0.005, 0.01)
    def lower(p):
        x, y, z = p
        slant = 0.42 * np.maximum(0.40 - y, 0)
        d = both(both(np.abs(x) - 1.265 + slant, np.maximum(z - 0.965 + slant, -z - 0.985 + slant * 0.3), 0.02), slab(y, 0.05, 0.405), 0.008)
        d = cut(d, both(rect(x + 0.895, y - 0.262, 0.325, 0.080, 0.012), 0.885 - z), 0.004)
        rib = np.abs(np.mod(z, 0.07) - 0.035) - 0.012
        return cut(d, both(both(rib, rect(z + 0.35, y - 0.22, 0.45, 0.08, 0.0)), 1.15 - np.abs(x)), 0.004)
    def keys(p):
        x, y, z = p
        return least(*[both(rect(x - a, y - 0.262, 0.120, 0.058, 0.010), slab(z, 0.8, 0.945 + 0.42 * (y - 0.262)), 0.010) for a in (-0.99, -0.71)])
    def ports(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        zz = z + 0.42 * np.maximum(0.40 - y, 0)
        for a in (0.535, 0.685):
            q = both(both(rect(x - a, y - 0.235, 0.056, 0.115, 0.010), (x - a) * 0.7 + (y - 0.235) * 0.7 - 0.092), slab(zz, 0.9, 0.985), 0.004)
            for i in range(4):
                q = cut(q, both(hyp(x - a + 0.022, y - 0.165 + i * 0.046) - 0.012, 0.95 - zz), 0.001)
                if i:
                    q = cut(q, both(hyp(x - a - 0.022, y - 0.165 + i * 0.046) - 0.012, 0.95 - zz), 0.001)
            d = np.minimum(d, q)
        return d
    def lamp(p):
        x, y, z = p
        return rise(rect(x + 1.185, y - 0.262, 0.018, 0.024, 0.004), z, 0.8, 0.925, 0.002)
    def feet(p):
        x, y, z = p
        return rise(rect(np.abs(x) - 0.95, np.abs(z) - 0.70, 0.08, 0.06, 0.03), y, 0, 0.07, 0.008)
    light = "#cbc8c3"
    return [("upper", upper, light, 0.52, 1), ("ribs", ribs, light, 0.55, 1), ("strip", strip, "#2b2a2d", 0.5, 1), ("lower", lower, "#77767b", 0.52, 1),
            ("keys", keys, "#8a898e", 0.45, 0), ("ports", ports, "#161618", 0.4, 0), ("lamp", lamp, "#8a1a14", 0.2, 0), ("feet", feet, "#222225", 0.8, 0)]
