from formen import *

BOUNDS, FACES = ((-1.45, 1.45), (-0.05, 0.75), (-1.05, 1.05)), 24000
TOP = 0.50
PRINTS = [("logo", "y", (0.0, 0.30), 0.30, 0.24, 0, {"color": "#3a3a40"}), ("maker", "y", (0.0, -0.42), 0.26, 0.055, 0, {"text": "SONY", "color": "#54545a"}),
          ("power", "y", (-0.98, 0.42), 0.13, 0.034, 0, {"text": "POWER", "color": "#4f9f8c"}), ("reset", "y", (-0.98, 0.06), 0.09, 0.026, 0, {"text": "RESET", "color": "#5f6f9c"}),
          ("open", "y", (0.98, 0.46), 0.12, 0.034, 0, {"text": "OPEN", "color": "#5f7fa8"}), ("one", "z", (-0.33, 0.445), 0.04, 0.045, 0, {"text": "1", "color": "#4a4a50"}), ("two", "z", (0.33, 0.445), 0.04, 0.045, 0, {"text": "2", "color": "#4a4a50"})]

def plan(x, z):
    """Der Deckel von oben: vorn rund, hinten gerade bis ans Scharnier."""
    return least(hyp(x, z - 0.02) - 0.655, both(np.abs(x) - 0.62, slab(z, -0.93, 0.0)))
MOVE = {"pivot": (0, 0.44, -0.90), "turn": -62, "cut": ("shell",), "whole": ("cover",),
        "lid": lambda p: both(plan(p[0], p[2]) + 0.004, 0.40 - p[1]), "bay": lambda p: both(plan(p[0], p[2]) - 0.004, np.maximum(0.25 - p[1], np.minimum(-0.86 - p[2], 0.395 - p[1])))}

def parts():
    lid = lambda x, z: hyp(x, z - 0.02) - 0.66
    def shell(p):
        x, y, z = p
        plan = rect(x, z, 1.345, 0.935, 0.035) + 0.035 * ss(0.28, 0.0, y)
        side = both(plan, slab(y, 0.05, TOP), 0.022)
        d = groove(side, y - 0.275, 0.006, 0.014)
        # Die Mitte liegt hinten tiefer, dort sitzt der Deckel.
        d = cut(d, both(slab(np.abs(x), -1, 0.63), both(z + 0.05, -(y - TOP + 0.045))), 0.008)
        d = cut(d, both(lid(x, z) - 0.012, TOP - 0.05 - y), 0.006)
        for a, b, r in ((-0.98, 0.42, 0.175), (0.98, 0.46, 0.175)):
            d = cut(d, both(hyp(x - a, z - b) - r, TOP - 0.02 - y), 0.006)
        d = cut(d, both(rect(x + 0.98, z - 0.06, 0.095, 0.055, 0.055), TOP - 0.02 - y), 0.005)
        for a in (-0.33, 0.33):
            d = cut(d, both(rect(x - a, y - 0.235, 0.245, 0.170, 0.015), 0.90 - z), 0.005)
        rib = np.abs(np.mod(z, 0.06) - 0.03) - 0.013
        return cut(d, both(both(rib, rect(z, y - 0.17, 0.80, 0.07, 0.0)), 1.30 - np.abs(x)), 0.004)
    def cover(p):
        x, y, z = p
        r = hyp(x, z - 0.02)
        disc = both(r - 0.65, y - TOP - 0.035 + 0.05 * ss(0.2, 0.66, r) ** 2, 0.022)
        tail = both(both(np.abs(x) - 0.615, slab(z, -0.925, 0.0)), y - TOP + 0.004, 0.012)
        d = both(np.minimum(disc, tail), 0.403 - y, 0.006)
        # Mulde vorn zum Anheben
        return groove(d, np.where(z < -0.3, np.abs(r - 0.655), 1), 0.004, 0.012)
    def knobs(p):
        x, y, z = p
        q = [both(hyp(x - a, z - b) - 0.166, slab(y, 0.4, TOP + 0.022 - 0.9 * ((x - a) ** 2 + (z - b) ** 2)), 0.012) for a, b in ((-0.98, 0.42), (0.98, 0.46))]
        return least(both(rect(x + 0.98, z - 0.06, 0.087, 0.047, 0.047), slab(y, 0.4, TOP + 0.012), 0.010), *q)
    def bays(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for a in (-0.33, 0.33):
            q = rise(rect(x - a, y - 0.235, 0.238, 0.163, 0.010), z, 0.80, 0.922, 0.005)
            q = pocket(q, rect(x - a, y - 0.318, 0.205, 0.030, 0.006), z, 0.86, 0.003)
            q = pocket(q, rect(x - a, y - 0.165, 0.215, 0.062, 0.030), z, 0.88, 0.005)
            d = np.minimum(d, q)
        return d
    def plugs(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for a in (-0.33, 0.33):
            for c in (-1, 0, 1):
                q = rise(rect(x - a - c * 0.130, y - 0.165, 0.059, 0.038, 0.012), z, 0.82, 0.912, 0.004)
                for i in (-1, 0, 1):
                    q = pocket(q, hyp(x - a - c * 0.130 - i * 0.034, y - 0.165) - 0.0115, z, 0.88, 0.001)
                d = np.minimum(d, q)
            d = np.minimum(d, rise(rect(x - a, y - 0.318, 0.202, 0.027, 0.003), z, 0.80, 0.872, 0.002))
        return d
    def lamp(p):
        x, y, z = p
        return both(rect(x + 0.98, z - 0.66, 0.014, 0.05, 0.004), slab(y, 0.4, TOP + 0.002), 0.002)
    def feet(p):
        x, y, z = p
        return rise(hyp(np.abs(x) - 1.12, np.abs(z) - 0.72) - 0.09, y, 0, 0.07, 0.008)
    grey = "#a5a4a8"
    return [("well", well(0.0, 0.02, 0.25, 0.635), "#6f6e73", 0.5, 0), ("shell", shell, grey, 0.5, 1), ("cover", cover, grey, 0.48, 1), ("knobs", knobs, "#9c9ba0", 0.42, 1), ("bays", bays, "#96959a", 0.5, 0),
            ("plugs", plugs, "#57575c", 0.45, 0), ("lamp", lamp, "#2f6e3a", 0.2, 0), ("feet", feet, "#3a3a3e", 0.8, 0)]
