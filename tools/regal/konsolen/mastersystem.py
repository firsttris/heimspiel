from formen import *

BOUNDS, FACES = ((-1.65, 1.65), (-0.05, 0.75), (-0.95, 0.95)), 22000
WHITE = "#dcdce0"
PRINTS = [("logo", "y", (-0.70, -0.20), 0.78, 0.10, 0, {"color": WHITE}), ("reset", "y", (0.30, 0.02), 0.12, 0.034, 0, {"text": "RESET", "color": WHITE}), ("pause", "y", (0.66, 0.02), 0.12, 0.034, 0, {"text": "PAUSE", "color": WHITE}),
          ("on", "y", (0.36, 0.235), 0.14, 0.034, 0, {"text": "POWER ON", "color": WHITE}), ("tv", "y", (0.715, 0.235), 0.13, 0.030, 0, {"text": "TV SYSTEM", "color": WHITE}),
          ("cart", "y", (0.48, -0.105), 0.30, 0.028, 0, {"text": "CARTRIDGE INPUT", "color": WHITE}), ("control", "z", (0.02, 0.275), 0.40, 0.032, 0, {"text": "CONTROL 1     CONTROL 2", "color": WHITE}),
          ("card", "z", (1.12, 0.275), 0.22, 0.032, 0, {"text": "CARD INPUT", "color": WHITE})]

def parts():
    def roof(x, z):
        """Hinten ein flacher First, nach vorn und zu den Seiten schräg."""
        front = 0.56 - 0.215 * np.maximum(z + 0.30, 0)
        side = 0.56 - 0.62 * np.maximum(np.abs(x) - 1.18, 0)
        return np.minimum(front, side)
    face = lambda x, z: rect(x - 0.48, z - 0.12, 0.44, 0.40, 0.006)
    def shell(p):
        x, y, z = p
        plan = rect(x, z, 1.52, 0.80, 0.03) + 0.05 * ss(0.22, 0.0, y)
        d = both(both(plan, (y - roof(x, z)) * 0.93, 0.012), 0.05 - y, 0.02)
        d = groove(d, y - 0.235, 0.006, 0.012)
        top = y - roof(x, z)
        d = cut(d, both(face(x, z), -top - 0.012), 0.003)
        # Modulschacht hinter dem roten Feld
        d = cut(d, both(rect(x - 0.48, z + 0.46, 0.40, 0.115, 0.010), -top - 0.05), 0.010)
        for a in (-0.17, 0.17):
            d = cut(d, both(rect(x - a, y - 0.155, 0.115, 0.052, 0.010), 0.72 - z), 0.004)
        d = cut(d, both(rect(x - 0.66, y - 0.155, 0.26, 0.062, 0.008), 0.55 - z), 0.005)
        rib = np.abs(np.mod(z, 0.055) - 0.0275) - 0.011
        d = cut(d, both(both(rib, slab(z, -0.7, 0.35)), both(1.40 - np.abs(x), 0.26 - y)), 0.003)
        return cut(d, both(rect(x + 1.20, y - 0.165, 0.14, 0.045, 0.006), 0.735 - z), 0.004)
    def red(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(face(x, z) + 0.004, slab(top, -0.06, 0.002), 0.003)
        d = cut(d, both(rect(np.abs(x - 0.48) - 0.18, z - 0.02, 0.168, 0.062, 0.006), -top - 0.010), 0.003)
        return d
    def line(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(np.maximum(np.abs(z - 0.545) - 0.006, np.abs(x) - 1.30), slab(top, -0.03, 0.0015))
        d = np.minimum(d, both(rect(x + 1.20, z - 0.64, 0.10, 0.024, 0.003), slab(top, -0.03, 0.0015)))
        return d
    def keys(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(rect(np.abs(x - 0.48) - 0.18, z - 0.02, 0.160, 0.054, 0.005), slab(top, -0.05, 0.010), 0.005)
        d = np.minimum(d, both(poly(x, z, [(0.24, 0.17), (0.24, 0.30), (0.50, 0.235)]) - 0.012, slab(top, -0.04, 0.006), 0.003))
        return np.minimum(d, both(rect(x - 0.715, z - 0.235, 0.095, 0.042, 0.004), slab(top, -0.04, 0.006), 0.003))
    def flap(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(rect(x - 0.48, z + 0.46, 0.375, 0.085, 0.008), slab(top, -0.12, -0.02 - 0.3 * np.abs(z + 0.46)), 0.006)
        return groove(d, z + 0.46, 0.004, 0.02)
    def ports(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for a in (-0.17, 0.17):
            u, v = x - a, y - 0.155
            q = rise(rect(u, v, 0.084 + 0.25 * v, 0.033, 0.010), z, 0.6, 0.752, 0.004)
            for i in range(5):
                q = pocket(q, hyp(u + 0.056 - i * 0.028, v - 0.012) - 0.008, z, 0.72, 0.001)
            for i in range(4):
                q = pocket(q, hyp(u + 0.042 - i * 0.028, v + 0.013) - 0.008, z, 0.72, 0.001)
            d = np.minimum(d, q)
        return d
    def button(p):
        x, y, z = p
        return rise(rect(x + 1.20, y - 0.165, 0.132, 0.037, 0.004), z, 0.6, 0.785, 0.006)
    def feet(p):
        x, y, z = p
        return rise(hyp(np.abs(x) - 1.25, np.abs(z) - 0.6) - 0.07, y, 0, 0.07, 0.008)
    black = "#1b1b1e"
    return [("shell", shell, black, 0.42, 1), ("red", red, "#c81f1d", 0.32, 0), ("line", line, "#b51d1b", 0.35, 0), ("keys", keys, "#131315", 0.3, 0),
            ("flap", flap, "#8b8c91", 0.4, 0), ("ports", ports, "#0b0b0d", 0.4, 0), ("button", button, "#1f1f22", 0.35, 0), ("feet", feet, "#0c0c0d", 0.8, 0)]
