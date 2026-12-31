"""Ein PC der ersten Stunde, etwa 1:2."""
from formen import *

BOUNDS, FACES = ((-1.25, 1.25), (-0.05, 1.95), (-1.1, 1.25)), 20000
GREEN = "#4fe07a"
PRINTS = [("p1", "z", (-0.34, 1.52), 0.52, 0.050, 0, {"text": "MS-DOS Version 6.22", "color": GREEN}), ("p2", "z", (-0.42, 1.40), 0.36, 0.050, 0, {"text": "C:\\>dir /w", "color": GREEN}), ("p3", "z", (-0.505, 1.28), 0.19, 0.050, 0, {"text": "C:\\>_", "color": GREEN})]

def parts():
    def case(p):
        x, y, z = p
        d = both(rect(x, y - 0.32, 1.0, 0.27, 0.03), slab(z, -0.95, 0.36), 0.014)
        d = pocket(d, rect(x - 0.32, y - 0.31, 0.655, 0.205, 0.006), z, 0.32, 0.003)
        rib = np.abs(np.mod(x, 0.040) - 0.020) - 0.0085
        d = pocket(d, both(rib, rect(x + 0.66, y - 0.20, 0.26, 0.085, 0.0)), z, 0.30, 0.002)
        d = pocket(d, rect(x + 0.86, y - 0.44, 0.055, 0.050, 0.004), z, 0.352, 0.002)
        return groove(d, np.where(z < 0.34, y - 0.09, 1), 0.004, 0.008)
    def drives(p):
        x, y, z = p
        u = np.abs(x - 0.32) - 0.33
        d = rise(rect(u, y - 0.31, 0.318, 0.198, 0.004), z, 0.1, 0.352, 0.004)
        d = pocket(d, rect(u, y - 0.335, 0.285, 0.010, 0.003), z, 0.25, 0.002)
        d = pocket(d, rect(u, y - 0.36, 0.085, 0.075, 0.005), z, 0.325, 0.004)
        lever = rise(rect(u, y - 0.375, 0.072, 0.065, 0.006), z, 0.2, 0.385, 0.008)
        return np.minimum(d, lever)
    def lamps(p):
        x, y, z = p
        return rise(rect(np.abs(x - 0.32) - 0.33 + 0.23, y - 0.17, 0.014, 0.010, 0.002), z, 0.2, 0.355, 0.001)
    def plate(p):
        x, y, z = p
        return rise(rect(x + 0.86, y - 0.44, 0.049, 0.044, 0.002), z, 0.2, 0.360, 0.002)
    def monitor(p):
        x, y, z = p
        k = 0.05 * ss(0.4, -0.9, z)
        d = both(rect(x, y - 1.24, 0.76 - k, 0.50 - k, 0.045), slab(z, -0.85, 0.34), 0.020)
        d = pocket(d, rect(x + 0.11, y - 1.25, 0.595, 0.425, 0.03), z, 0.02, 0.010)
        d = pocket(d, rect(x - 0.60, y - 1.25, 0.095, 0.425, 0.012), z, 0.325, 0.004)
        rib = np.abs(np.mod(z, 0.05) - 0.025) - 0.010
        d = cut(d, both(both(rib, slab(z, -0.7, 0.0)), both(np.abs(x) - 0.5, 1.68 - y)), 0.003)
        stand = least(*[both(hyp(np.abs(x) - 0.42, np.abs(z + 0.2) - 0.35) - 0.055, slab(y, 0.58, 0.76)) for _ in (0,)])
        return np.minimum(d, stand)
    def bezel(p):
        x, y, z = p
        d = rise(rect(x + 0.11, y - 1.25, 0.590, 0.420, 0.026), z, 0.1, 0.312, 0.004)
        q = rect(x + 0.11, y - 1.25, 0.495, 0.335, 0.05)
        return cut(d, both(q - 0.6 * np.maximum(z - 0.25, 0), 0.20 - z), 0.004)
    def tube_(p):
        x, y, z = p
        return rise(rect(x + 0.11, y - 1.25, 0.505, 0.345, 0.05), z, 0.0, 0.275 - 0.09 * ((x + 0.11) ** 2 + (y - 1.25) ** 2), 0.004)
    def knobs(p):
        x, y, z = p
        return least(*[rise(hyp(x - 0.60, y - b) - 0.034, z, 0.2, 0.372, 0.008) for b in (1.06, 0.95)])
    def deck(q):
        """Die Tastatur, leicht schräg."""
        x, y, z = q
        b, a = turn(y - 0.055, z - 0.80, -7)
        return x, b, a
    def board(p):
        x, b, a = deck(p)
        d = both(rect(x, a, 1.16, 0.33, 0.03), slab(b, -0.02, 0.085), 0.018)
        for cx, w in ((-0.985, 0.120), (-0.12, 0.720), (0.88, 0.235)):
            d = cut(d, both(rect(x - cx, a + 0.01, w, 0.262, 0.008), 0.045 - b), 0.004)
        return d
    def keys(p):
        x, b, a = deck(p)
        P = 0.1025
        row = np.clip(np.round((a + 0.01) / P), -2, 2)
        shift = 0.026 * (row + 2)
        out = []
        for lo, hi, off in ((-1.09, -0.88, 0), (-0.825, 0.585, 1), (0.66, 1.10, 0)):
            u = x - lo - P / 2 - shift * off
            n = int(round((hi - lo) / P))
            k = np.clip(np.round(u / P), 0, n - 1 - off * (row > 0.5))
            # Leertaste
            q = rect(u - k * P, a + 0.01 - row * P, 0.044, 0.044, 0.008)
            if off:
                q = np.where(row > 1.5, rect(x + 0.10, a + 0.01 - 2 * P, 0.40, 0.044, 0.008), q)
            grow = 0.10 * np.maximum(b - 0.05, 0) * 1.6
            out.append(both(q + grow, slab(b, 0.0, 0.118 + 0.25 * (a + 0.01 - row * P) ** 2 * 10 * 0.4), 0.006))
        return least(*out)
    beige, dark = "#c2b8a4", "#8f8879"
    return [("case", case, beige, 0.55, 1), ("drives", drives, "#1d1d1f", 0.45, 1), ("lamps", lamps, "#8a1a14", 0.2, 0), ("plate", plate, "#a9abb0", 0.25, 0), ("monitor", monitor, beige, 0.55, 1),
            ("bezel", bezel, "#a49b88", 0.55, 1), ("tube", tube_, "#0f1a15", 0.07, 0), ("knobs", knobs, "#26262a", 0.4, 0), ("board", board, beige, 0.55, 1), ("keys", keys, "#d3cab8", 0.5, 0)]
