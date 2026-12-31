from formen import *

BOUNDS, FACES = ((-1.05, 1.05), (-0.05, 0.9), (-1.1, 1.1)), 24000
def roof(x, z):
    """Zur Mitte erhaben, nach vorn und zu den Seiten abfallend."""
    return 0.735 - 0.15 * ss(-0.5, 1.0, z) ** 1.2 - 0.075 * ss(0.35, 0.95, np.abs(x)) ** 1.3
PRINTS = [("logo", "y", (0.0, -0.20), 0.42, 0.34, 0, {"color": "#d8692c"}), ("a", "z", (-0.51, 0.355), 0.03, 0.03, 0, {"text": "A", "color": "#9a9a9c"}), ("b", "z", (-0.17, 0.355), 0.03, 0.03, 0, {"text": "B", "color": "#9a9a9c"}),
          ("c", "z", (0.17, 0.355), 0.03, 0.03, 0, {"text": "C", "color": "#9a9a9c"}), ("d", "z", (0.51, 0.355), 0.03, 0.03, 0, {"text": "D", "color": "#9a9a9c"}),
          ("power", "y", (-0.76, 0.70), 0.10, 0.028, 0, {"text": "POWER", "color": "#b4b4b6"}), ("open", "y", (0.76, 0.70), 0.09, 0.028, 0, {"text": "OPEN", "color": "#b4b4b6"})]

def plan(x, z):
    return hyp(x, z + 0.16) - 0.66
MOVE = {"pivot": (0, 0.66, -0.80), "turn": -62, "split": ("shell", "wedge"),
        "lid": lambda p: both(plan(p[0], p[2]) + 0.004, roof(p[0], p[2]) - 0.06 - p[1]), "bay": lambda p: both(plan(p[0], p[2]), 0.42 - p[1])}

def parts():
    lid = lambda x, z: hyp(x, z + 0.16) - 0.66
    tri = lambda x, z: poly(x, z, [(-0.17, 0.40), (0.17, 0.40), (0.0, 0.70)])
    def shell(p):
        x, y, z = p
        plan = rect(x, z, 0.95, 0.975, 0.05) + 0.045 * ss(0.30, 0.75, y)
        d = both(both(plan, (y - roof(x, z)) * 0.95, 0.03), 0.135 - y, 0.02)
        base = rise(rect(x, z - 0.0, 0.83, 0.90, 0.10), y, 0.03, 0.16, 0.02)
        d = join(d, base, 0.01)
        top = y - roof(x, z)
        d = groove(d, np.where(y > 0.4, lid(x, z), 1), 0.007, 0.02)
        # Die beiden Fugen vom Deckel zu den hinteren Ecken und zu den Seiten
        a, b = turn(np.abs(x) - 0.60, z + 0.62, 47)
        d = groove(d, np.where((y > 0.4) & (z < -0.30) & (lid(x, z) > 0), np.abs(b + 0.0), 1), 0.007, 0.02)
        d = cut(d, both(tri(x, z), -top - 0.05), 0.004)
        d = cut(d, both(hyp(np.abs(x) - 0.76, z - 0.70) - 0.112, -top - 0.03), 0.004)
        # Tafel mit den vier Anschlüssen
        d = cut(d, both(rect(x, y - 0.27, 0.70, 0.135, 0.02), 0.86 - z), 0.006)
        rib = np.abs(np.mod(z, 0.052) - 0.026) - 0.011
        return cut(d, both(both(rib, rect(z - 0.42, y - 0.34, 0.155, 0.10, 0.0)), 0.86 - np.abs(x)), 0.004)
    def wedge(p):
        x, y, z = p
        return both(both(tri(x, z) + 0.008, y - roof(x, z) - 0.004 - 0.12 * (z - 0.40), 0.008), roof(x, z) - 0.08 - y)
    def knobs(p):
        x, y, z = p
        top = y - roof(x, z)
        r = hyp(np.abs(x) - 0.76, z - 0.70)
        return both(r - 0.104, slab(top, -0.08, 0.014 - 1.2 * r ** 2), 0.010)
    def panel(p):
        x, y, z = p
        d = rise(rect(x, y - 0.27, 0.692, 0.127, 0.016), z, 0.85, 0.975, 0.008)
        for a in (-0.51, -0.17, 0.17, 0.51):
            d = pocket(d, rect(x - a, y - 0.262, 0.088, 0.070, 0.045), z, 0.935, 0.012)
        return d
    def ports(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for a in (-0.51, -0.17, 0.17, 0.51):
            q = rise(both(rect(x - a, y - 0.262, 0.066, 0.052, 0.012), y - 0.262 - 0.046 + 0.3 * np.maximum(np.abs(x - a) - 0.03, 0), 0.006), z, 0.88, 0.950, 0.004)
            q = pocket(q, rect(x - a, y - 0.262, 0.052, 0.036, 0.006), z, 0.915, 0.003)
            d = least(d, q, rise(rect(x - a, y - 0.272, 0.036, 0.010, 0.004), z, 0.88, 0.942, 0.002))
        return d
    def lamp(p):
        x, y, z = p
        top = y - roof(x, z)
        return both(tri(x, (z - 0.485) * 2.2 + 0.485) + 0.05, slab(top, -0.03, 0.008), 0.003)
    def feet(p):
        x, y, z = p
        return rise(hyp(np.abs(x) - 0.65, np.abs(z) - 0.70) - 0.08, y, 0, 0.05, 0.008)
    white = "#dcdcda"
    return [("well", well(0.0, -0.16, 0.42, 0.63), "#a9a9a8", 0.45, 0), ("shell", shell, white, 0.45, 1), ("wedge", wedge, "#c9c9c9", 0.4, 0), ("knobs", knobs, "#d3d3d2", 0.35, 0), ("panel", panel, "#d2d2d0", 0.42, 0),
            ("ports", ports, "#1b1b1d", 0.4, 0), ("feet", feet, "#4a4a4c", 0.8, 0)]
