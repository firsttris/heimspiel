from formen import *

BOUNDS, FACES = ((-1.5, 1.5), (-0.05, 0.8), (-1.15, 1.2)), 24000
CX, CZ, R = 0.42, -0.20, 0.735
WHITE = "#d9d9dd"
PRINTS = [("bits", "y", (CX, CZ + 0.12), 0.40, 0.13, 0, {"text": "16-BIT", "color": "#c9a24a"}), ("logo", "y", (0.72, 0.93), 0.62, 0.075, 0, {"color": WHITE}),
          ("power", "y", (-0.62, 0.30), 0.13, 0.030, 0, {"text": "POWER", "color": WHITE}), ("reset", "y", (-0.62, 0.62), 0.12, 0.030, 0, {"text": "RESET", "color": "#4f86d8"}), ("phones", "y", (-0.98, 0.62), 0.20, 0.028, 0, {"text": "PHONES VOL", "color": WHITE})]

def parts():
    def roof(x, z):
        return 0.50 - 0.05 * ss(-0.9, 0.55, z) - 0.24 * ss(0.62, 1.12, z) ** 1.0
    r = lambda x, z: hyp(x - CX, z - CZ)
    def shell(p):
        x, y, z = p
        plan = rect(x, z, 1.38, 1.05, 0.04) + 0.05 * ss(0.20, 0.0, y)
        d = both(both(plan, (y - roof(x, z)) * 0.9, 0.030), 0.05 - y, 0.02)
        d = both(d, 0.7071 * (np.abs(x) - 1.38 + y - roof(x, z)) + 0.035, 0.01)
        d = groove(d, y - 0.185, 0.006, 0.012)
        top = y - roof(x, z)
        rib = np.abs(np.mod(z, 0.066) - 0.033) - 0.014
        d = cut(d, both(both(rib, rect(x + 0.98, z + 0.55, 0.26, 0.36, 0.0)), -top - 0.05), 0.004)
        d = cut(d, both(rect(x + 0.98, z - 0.34, 0.075, 0.20, 0.010), -top - 0.05), 0.005)
        d = cut(d, both(rect(x + 0.62, z - 0.17, 0.15, 0.085, 0.010), -top - 0.04), 0.005)
        d = cut(d, both(rect(x + 0.62, z - 0.47, 0.135, 0.080, 0.010), -top - 0.03), 0.005)
        for a in (0.12, 0.48):
            d = cut(d, both(rect(x - a, y - 0.125, 0.120, 0.050, 0.010), 0.96 - z), 0.004)
        return cut(d, both(hyp(x + 1.15, y - 0.125) - 0.028, 0.98 - z), 0.003)
    def disc(p):
        x, y, z = p
        q = r(x, z)
        level = 0.545 - 0.03 * ss(-0.9, 0.5, z)
        # Breiter Rand, innen eine flache Schale
        h = level + 0.03 * ss(0.44, 0.62, q)
        d = both(q - R, slab(y, 0.35, h), 0.020)
        d = groove(d, np.where(y > 0.5, np.abs(q - 0.665), 1), 0.004, 0.010)
        d = cut(d, both(rect(x - CX, z - CZ + 0.32, 0.46, 0.085, 0.040), level - 0.04 - y), 0.012)
        return d
    def flap(p):
        x, y, z = p
        level = 0.545 - 0.03 * ss(-0.9, 0.5, z)
        d = both(rect(x - CX, z - CZ + 0.32, 0.45, 0.075, 0.03), slab(y, 0.36, level - 0.015 - 0.2 * np.abs(z - CZ + 0.32)), 0.006)
        return groove(d, z - CZ + 0.32, 0.004, 0.02)
    def arc(p):
        x, y, z = p
        q = r(x, z)
        level = 0.545 - 0.03 * ss(-0.9, 0.5, z)
        return both(both(ring(q - 0.565, 0.085), np.abs(x - CX) - 0.30 - 0.0 * z), np.maximum(CZ + 0.3 - z, slab(y, 0.4, level + 0.0025 + 0.03 * ss(0.44, 0.62, q))), 0.002)
    def tile(p):
        x, y, z = p
        level = 0.545 - 0.03 * ss(-0.9, 0.5, z)
        return both(rect(x - CX, z - CZ - 0.12, 0.27, 0.20, 0.02), slab(y, 0.4, level + 0.002), 0.002)
    def sliders(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(rect(x + 0.98, z - 0.40, 0.060, 0.060, 0.008), slab(top, -0.08, 0.035 - 0.25 * np.abs(z - 0.40)), 0.006)
        return np.minimum(d, both(rect(x + 0.56, z - 0.17, 0.060, 0.070, 0.008), slab(top, -0.08, 0.030), 0.008))
    def reset(p):
        x, y, z = p
        return both(rect(x + 0.62, z - 0.47, 0.127, 0.072, 0.008), slab(y - roof(x, z), -0.08, 0.018), 0.010)
    def ports(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for a in (0.12, 0.48):
            u, v = x - a, y - 0.125
            q = rise(rect(u, v, 0.086 + 0.25 * v, 0.032, 0.010), z, 0.85, 1.005, 0.004)
            for i in range(5):
                q = pocket(q, hyp(u + 0.056 - i * 0.028, v - 0.012) - 0.008, z, 0.97, 0.001)
            for i in range(4):
                q = pocket(q, hyp(u + 0.042 - i * 0.028, v + 0.013) - 0.008, z, 0.97, 0.001)
            d = np.minimum(d, q)
        return d
    def lamp(p):
        x, y, z = p
        return both(hyp(x - CX, z - CZ - 0.565) - 0.014, slab(y, 0.4, 0.560), 0.003)
    black = "#1a1a1d"
    return [("shell", shell, black, 0.44, 1), ("disc", disc, "#18181b", 0.28, 0), ("flap", flap, "#101012", 0.4, 0), ("arc", arc, "#8e1f5c", 0.3, 0), ("tile", tile, "#0e0e10", 0.18, 0),
            ("sliders", sliders, "#2c2c30", 0.4, 0), ("reset", reset, "#2a66c4", 0.35, 0), ("ports", ports, "#0b0b0d", 0.4, 0), ("lamp", lamp, "#a51d16", 0.2, 0)]
