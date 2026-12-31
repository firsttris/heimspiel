from formen import *

BOUNDS, FACES = ((-0.85, 0.85), (-0.05, 1.3), (-1.25, 0.95)), 22000
PRINTS = [("logo", "y", (0.0, -0.08), 0.42, 0.13, 0, {"color": "#d6d6dc"}), ("open", "y", (-0.56, 0.60), 0.09, 0.026, 0, {"text": "OPEN", "color": "#b7b3d8"})]

def plan(x, z):
    return hyp(x, z + 0.08) - 0.665
MOVE = {"pivot": (0, 1.02, -0.73), "turn": -62, "split": ("shell",), "whole": ("cap",),
        "lid": lambda p: both(plan(p[0], p[2]) + 0.004, 0.985 - p[1]), "bay": lambda p: both(plan(p[0], p[2]), 0.80 - p[1])}

def parts():
    TOP = 1.06
    def shell(p):
        x, y, z = p
        d = box(p, (-0.75, 0.75), (0.05, TOP), (-0.78, 0.78), 0.028, 0.05)
        d = groove(d, np.where(z < 0.76, y - 0.30, 1), 0.005, 0.012)
        d = groove(d, np.where(y > 0.9, hyp(x, z + 0.08) - 0.665, 1), 0.005, 0.014)
        d = cut(d, both(hyp(x, z + 0.08) - 0.385, TOP - 0.03 - y), 0.005)
        for a, b, r in ((-0.56, -0.58, 0.105), (0.56, 0.60, 0.092), (-0.56, 0.60, 0.092)):
            d = cut(d, both(ring(hyp(x - a, z - b) - r, 0.006), TOP - 0.012 - y), 0.002)
        # Lüftungsgitter an den Seiten
        u, v = np.abs(np.mod(z, 0.075) - 0.0375) - 0.029, np.abs(np.mod(y, 0.075) - 0.0375) - 0.029
        d = cut(d, both(both(np.maximum(u, v), rect(z - 0.0, y - 0.66, 0.30, 0.225, 0.0)), 0.71 - np.abs(x)), 0.003)
        return cut(d, both(rect(x, y - 0.56, 0.585, 0.375, 0.05), 0.755 - z), 0.006)
    def front(p):
        x, y, z = p
        plan = both(rect(x, y - 0.56, 0.578, 0.368, 0.045), np.abs(x) - 0.578 + 0.10 * np.maximum(0.56 - y, 0))
        d = rise(plan, z, 0.6, 0.835 - 0.05 * ((y - 0.56) / 0.37) ** 2, 0.020)
        for a in (-0.42, -0.14, 0.14, 0.42):
            d = pocket(d, hyp(x - a, y - 0.70) - 0.078, z, 0.76, 0.008)
        for a in (-0.25, 0.25):
            d = groove(d, np.where(z > 0.7, rect(x - a, y - 0.40, 0.205, 0.068, 0.008), 1), 0.004, 0.012)
        return d
    def ports(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for a in (-0.42, -0.14, 0.14, 0.42):
            q = rise(hyp(x - a, y - 0.70) - 0.072, z, 0.7, 0.805, 0.006)
            q = pocket(q, both(hyp(x - a, y - 0.70) - 0.052, y - 0.70 - 0.030), z, 0.75, 0.003)
            d = np.minimum(d, q)
        return d
    def cap(p):
        x, y, z = p
        return both(hyp(x, z + 0.08) - 0.378, slab(y, 1.0, TOP + 0.010), 0.010)
    def knobs(p):
        x, y, z = p
        return both(hyp(x + 0.56, z + 0.58) - 0.082, slab(y, 0.9, TOP + 0.030), 0.012)
    def two(p):
        x, y, z = p
        return least(*[both(hyp(x - a, z - 0.60) - 0.080, slab(y, 0.9, TOP + 0.006), 0.006) for a in (-0.56, 0.56)])
    def handle(p):
        x, y, z = p
        # Ein flacher Bügel hinten
        q = rect(x, z + 0.86, 0.60, 0.28, 0.20)
        d = both(both(ring(q + 0.055, 0.055), slab(y, 0.72, 0.90)), z + 0.76, 0.02)
        return d
    def feet(p):
        x, y, z = p
        return rise(rect(np.abs(x) - 0.55, np.abs(z) - 0.60, 0.07, 0.07, 0.02), y, 0, 0.07, 0.008)
    violet = "#4a3d94"
    return [("well", well(0.0, -0.08, 0.80, 0.44), "#1b1b1f", 0.4, 0), ("shell", shell, violet, 0.40, 1), ("front", front, "#b9b9c0", 0.34, 0), ("ports", ports, "#17171a", 0.35, 0), ("cap", cap, "#0f0f12", 0.10, 0),
            ("knobs", knobs, "#c9c8d2", 0.35, 0), ("two", two, violet, 0.36, 0), ("handle", handle, "#1a1a1e", 0.4, 1), ("feet", feet, "#0e0e10", 0.8, 0)]
