from formen import *

# Geprägt wie am Original: Text, Richtung, Mitte, Höhe der Buchstaben
LETTERS = [("POWER", "y", (-0.74, 0.445), 0.036), ("RESET", "y", (0.74, 0.40), 0.036), ("MEMORY EXPANSION", "y", (0, 0.475), 0.032),
           ("ON", "y", (-0.915, 0.235), 0.022), ("OFF", "y", (-0.915, 0.30), 0.022)]
LETTERS += [("." * (i + 1), "z", (x, 0.192), 0.05) for i, x in enumerate((-0.70, -0.415, 0.415, 0.70))]
PRINTS = [("logo", "z", (0.0, 0.405), 0.43, 0.062, 0)]

def parts():
    grey, light, black = "#3b3b40", "#b0b2b6", "#060607"
    def lip(x):
        return 0.46 + 0.145 * np.exp(-((x / 0.40) ** 2)) + 0.02 * ss(0.6, 1.1, np.abs(x))
    def hill(x, z):
        back = 0.61 + 0.12 * ss(-0.95, 0.12, z)
        t = ss(0.02, 0.86, z)
        return back + (lip(x) - back) * t
    def edge(x, z):
        """Rand der flachen Mulde um Schacht und Lüftung."""
        side = np.abs(x) - (0.66 - 0.10 * (z + 0.35))
        arc = z - (0.06 - 0.20 * (x / 0.62) ** 2)
        return both(side, arc, 0.22)
    def roof(x, z):
        return hill(x, z) - 0.055 * ss(0.035, -0.035, edge(x, z)) * (0.55 + 0.45 * ss(-0.95, -0.1, z))
    def vents(x, z):
        rib = np.abs(np.mod(x - 0.30 * (z + 0.1) + 0.034, 0.068) - 0.034) - 0.0185
        return both(both(rib, both(z - (0.005 - 0.17 * (x / 0.6) ** 2), -0.175 - z)), np.abs(x) - 0.585, 0.006)
    def shell(p):
        x, y, z = p
        # Unterhalb der Haube tritt die Front etwas zurück.
        plan = rect(x, z + 0.07, 1.13 - 0.02 * ss(0.5, 0, y), 0.86, 0.24) + 0.022 * ss(lip(x) - 0.045, lip(x) - 0.075, y) * ss(0.45, 0.6, z)
        top = y - roof(x, z)
        d = both(both(plan, top * 0.93, 0.045), 0.05 - y, 0.03)
        fx, fz = np.abs(x) - 1.065, z - 0.70
        foot = both(rect(fx, fz, 0.235, 0.275, 0.19), slab(y, 0.03, 0.375 - 0.10 * ss(0.0, 0.3, hyp(np.maximum(fx, 0), np.maximum(fz, 0)))), 0.05)
        d = join(d, foot, 0.03)
        d = groove(d, y - 0.235, 0.007, 0.011)
        d = cut(d, both(rect(x, z + 0.40, 0.63, 0.115, 0.03), -top - 0.075), 0.022)
        d = cut(d, both(vents(x, z), -top - 0.09), 0.004)
        lid = rect(x, z - 0.36, 0.37 + 0.06 * (z - 0.36), 0.20, 0.07)
        d = groove(d, np.where(y > 0.4, lid, 1), 0.009, 0.014)
        d = cut(d, both(rect(x, z - 0.205, 0.075, 0.026, 0.012), -top - 0.03), 0.006)
        for i in range(4):
            d = cut(d, both(hyp(x + 0.10 - i * 0.066, z - 0.275) - 0.006, -top - 0.01), 0.002)
        for k in (-1, 1):
            u, v = x - k * 0.74, z - 0.35
            d = cut(d, both(rect(u, v, 0.105, 0.19, 0.10), -top - 0.05), 0.012)
        # Gitter an den Seiten
        rib = np.abs(np.mod(z, 0.06) - 0.03) - 0.014
        d = cut(d, both(both(rib, rect(z + 0.35, y - 0.20, 0.38, 0.09, 0.0)), 1.04 - np.abs(x)), 0.004)
        for cx in (-0.70, -0.415, 0.415, 0.70):
            d = cut(d, both(hyp(x - cx, y - 0.265) - 0.128, 0.70 - z), 0.008)
        d = cut(d, both(badge2(x, y) - 0.006, 0.73 - z), 0.006)
        # Rückseite: großer Schacht fürs Netzteil
        d = cut(d, both(rect(x - 0.25, y - 0.26, 0.55, 0.16, 0.02), z + 0.80), 0.01)
        return cut(d, both(rect(x + 0.72, y - 0.22, 0.24, 0.12, 0.02), z + 0.86), 0.01)
    def badge2(x, y):
        v = y - 0.395
        return rect(x / (1 + 0.42 * v), v, 0.262, 0.132, 0.035)
    def pads(p):
        x, y, z = p
        return both(np.where(z > 0, rect(np.abs(x) - 1.065, z - 0.70, 0.19, 0.23, 0.16), rect(np.abs(x) - 0.88, z + 0.70, 0.16, 0.14, 0.12)), slab(y, 0.0, 0.06), 0.01)
    def badge(p):
        x, y, z = p
        return both(badge2(x, y), slab(z, 0.70, 0.779), 0.007)
    def flaps(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(rect(x, z + 0.385, 0.612, 0.088, 0.02), slab(top, -0.12, -0.034 - 0.10 * np.abs(z + 0.385)), 0.008)
        d = groove(d, z + 0.385, 0.006, 0.02)
        return groove(d, np.abs(x) - 0.41, 0.004, 0.006)
    def rings(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for cx in (-0.70, -0.415, 0.415, 0.70):
            u, v = x - cx, y - 0.265
            r = hyp(u, v)
            e = both(r - 0.122, slab(z, 0.68, 0.815), 0.018)
            hole = both(r - 0.090, -v - 0.052, 0.012)
            e = cut(e, both(hole, 0.765 - z), 0.006)
            isle = both(both(r - 0.074, -v - 0.036, 0.012), slab(z, 0.70, 0.806), 0.006)
            isle = cut(isle, both(rect(u, v - 0.002, 0.056, 0.024, 0.024), 0.765 - z), 0.004)
            d = np.minimum(d, np.minimum(e, isle))
        return d
    def pins(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for cx in (-0.70, -0.415, 0.415, 0.70):
            for i in (-1, 0, 1):
                d = np.minimum(d, both(hyp(x - cx - i * 0.034, y - 0.267) - 0.0115, slab(z, 0.75, 0.80), 0.003))
        return d
    def knobs(p):
        x, y, z = p
        top = y - roof(x, z)
        u, v = np.abs(x) - 0.74, z - 0.35
        well = both(rect(u, v, 0.108, 0.193, 0.10), slab(top, -0.09, -0.045))
        reset = both(both(rect(u, v - 0.0, 0.096, 0.181, 0.092), slab(top, -0.09, 0.016), 0.02), -x)
        power = both(both(rect(u, v - 0.035, 0.094, 0.142, 0.09), slab(top, -0.09, 0.010), 0.016), x)
        ridge = both(hyp(top - 0.012, (v + 0.055) * 0.7) - 0.030, rect(u, v, 0.092, 0.177, 0.09), 0.01)
        power = join(power, both(ridge, x), 0.012)
        return np.minimum(well, np.minimum(reset, power))
    def lamp(p):
        x, y, z = p
        return both(rect(x, y - 0.165, 0.062, 0.018, 0.018), slab(z, 0.70, 0.772), 0.005)
    return [("shell", shell, grey, 0.5, 1), ("pads", pads, "#111113", 0.8, 0), ("badge", badge, black, 0.09, 0), ("flaps", flaps, light, 0.5, 1),
            ("rings", rings, light, 0.42, 0), ("pins", pins, "#1b1b1d", 0.4, 0), ("knobs", knobs, "#34343a", 0.38, 0), ("lamp", lamp, "#3a0c0a", 0.2, 0)]
