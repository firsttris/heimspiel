"""Mega Drive 2, einzeln und unter Mega-CD und 32X."""
from formen import *

def md2(cx=0.0, y0=0.0, wide=1.02):
    """Teile an der Stelle cx auf der Höhe y0; Tiefe z -1..1."""
    at = lambda p: (p[0] - cx, p[1] - y0, p[2])
    def roof(x, z):
        return 0.50 - 0.035 * ss(0.10, 0.9, z)
    def oval(x, z):
        return hyp(x, (z + 0.34) * 1.12) - 0.66
    def shell(p):
        x, y, z = at(p)
        front = poly(x, z, [(-wide, -0.98), (wide, -0.98), (wide, 0.72), (wide - 0.20, 0.96), (-wide + 0.20, 0.96), (-wide, 0.72)]) - 0.015
        d = both(both(front, (y - roof(x, z)), 0.045), (y - 0.36 + 0.85 * (z - 0.98)) * 0.76, 0.03)
        d = both(d, 0.04 - y, 0.02)
        # Unten tritt es zurück.
        d = cut(d, both(slab(y, -1, 0.13), -(front + 0.03)), 0.006)
        top = y - roof(x, z)
        ringed = both(both(oval(x, z), top - 0.028, 0.022), 0.4 - y)
        d = join(d, ringed, 0.008)
        d = cut(d, both(oval(x, z) + 0.05, -(top - 0.004)), 0.012)
        d = cut(d, both(rect(x, z + 0.36, 0.44, 0.075, 0.03), -(top + 0.03)), 0.01)
        rib = np.abs(np.mod(x, 0.05) - 0.025) - 0.011
        d = cut(d, both(both(rib, rect(x, z + 0.93, wide - 0.08, 0.05, 0.0)), -top - 0.05), 0.003)
        d = cut(d, both(rect(x, z - 0.42, 0.20, 0.075, 0.012), -top - 0.018), 0.004)
        d = cut(d, both(rect(x, z - 0.66, 0.55, 0.045, 0.045), -top - 0.022), 0.006)
        for a in (-0.22, 0.12):
            d = cut(d, both(rect(x - a, y - 0.205, 0.13, 0.062, 0.015), 0.93 - z), 0.004)
        return d
    def flap(p):
        x, y, z = at(p)
        top = y - roof(x, z)
        d = both(rect(x, z + 0.36, 0.43, 0.065, 0.025), slab(top, -0.09, -0.012 - 0.2 * np.abs(z + 0.36)), 0.006)
        return groove(d, z + 0.36, 0.004, 0.02)
    def knobs(p):
        x, y, z = at(p)
        top = y - roof(x, z)
        return both(rect(np.abs(x) - 0.42, z - 0.66, 0.105, 0.030, 0.030), slab(top, -0.05, 0.010), 0.008)
    def badge(p):
        x, y, z = at(p)
        return both(rect(x, z - 0.42, 0.192, 0.067, 0.008), slab(y - roof(x, z), -0.05, -0.008), 0.003)
    def ports(p):
        x, y, z = at(p)
        d = np.full_like(x, 9.0)
        for a in (-0.22, 0.12):
            u, v = x - a, y - 0.205
            q = rise(rect(u, v, 0.092 + 0.25 * v, 0.036, 0.012), z, 0.85, 0.955, 0.004)
            for i in range(5):
                q = pocket(q, hyp(u + 0.060 - i * 0.030, v - 0.013) - 0.0085, z, 0.91, 0.001)
            for i in range(4):
                q = pocket(q, hyp(u + 0.045 - i * 0.030, v + 0.014) - 0.0085, z, 0.91, 0.001)
            d = np.minimum(d, q)
        return d
    def lamp(p):
        x, y, z = at(p)
        return both(rect(x + 0.0, z - 0.66, 0.030, 0.012, 0.004), slab(y - roof(x, z), -0.05, -0.012), 0.002)
    black = "#1e1f22"
    return [("shell", shell, black, 0.40, 1), ("flap", flap, "#17181a", 0.45, 0), ("knobs", knobs, "#2a2b2f", 0.3, 0), ("badge", badge, "#121315", 0.25, 0),
            ("ports", ports, "#0d0d0f", 0.4, 0), ("lamp", lamp, "#8a1b14", 0.2, 0)]
