from formen import *

BOUNDS, FACES = ((-0.72, 0.72), (-0.5, 0.5), (-0.14, 0.14)), 16000
PRINTS = [("label", "z", (0.0, 0.085), 0.80, 0.42, 0, {"color": "#ffffff"})]

def parts():
    def shell(p):
        x, y, z = p
        # Die europäische Form: runde Schultern, seitlich Griffrillen
        plan = both(rect(x, y, 0.645, 0.43, 0.05), y - 0.43 + 0.30 * np.maximum(np.abs(x) - 0.36, 0) ** 1.6, 0.05)
        d = both(plan, np.abs(z) - 0.088 + 0.022 * ss(0.47, 0.53, np.abs(x)), 0.020)
        for i in range(6):
            d = groove(d, np.where((z > 0.02) & (np.abs(x) > 0.525), y - 0.24 + i * 0.085, 1), 0.012, 0.014)
        d = pocket(d, rect(x, y - 0.085, 0.415, 0.225, 0.03), z, 0.080, 0.004)
        d = pocket(d, rect(x, y + 0.27, 0.19, 0.060, 0.02), z, 0.070, 0.008)
        d = groove(d, z + 0.010, 0.0025, 0.006)
        for s in (-1, 1):
            d = pocket(d, hyp(x - s * 0.47, y + 0.33) - 0.026, z, 0.050, 0.004)
        return cut(d, both(rect(x, z, 0.42, 0.045, 0.01), y + 0.36), 0.004)
    def screws(p):
        x, y, z = p
        return rise(hyp(np.abs(x) - 0.47, y + 0.33) - 0.019, z, 0.0, 0.056, 0.004)
    def board(p):
        x, y, z = p
        return both(rect(x, z, 0.38, 0.008, 0.002), slab(y, -0.41, -0.3))
    return [("shell", shell, "#a3a3a8", 0.5, 1), ("screws", screws, "#8b8d92", 0.3, 0), ("board", board, "#2d5a36", 0.4, 0)]
