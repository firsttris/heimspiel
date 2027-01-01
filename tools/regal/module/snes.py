from formen import *

BOUNDS, FACES = ((-0.72, 0.72), (-0.5, 0.5), (-0.14, 0.14)), 16000
PRINTS = [("label", "z", (0.0, 0.085), 0.80, 0.42, 0, {"color": "#ffffff"})]

def parts():
    def shell(p):
        x, y, z = p
        # Die europäische Form: oben ein flacher Bogen mit runden Ecken, links und rechts durch je eine Fuge ein Flügel abgesetzt
        plan = both(both(np.abs(x) - 0.645, -0.43 - y), y - 0.43 + 0.115 * (x / 0.645) ** 2, 0.060)
        wing = ss(0.462, 0.480, np.abs(x))
        d = both(plan, np.abs(z) - 0.090 + 0.008 * wing + 0.030 * ss(0.50, 0.66, np.abs(x)) ** 2, 0.022)
        d = groove(d, np.where(z > 0, np.abs(x) - 0.470, 1), 0.004, 0.012)
        d = pocket(d, rect(x, y - 0.085, 0.415, 0.225, 0.03), z, 0.084, 0.003)
        d = groove(d, z + 0.010, 0.0025, 0.006)
        return cut(d, both(rect(x, z, 0.42, 0.045, 0.01), y + 0.36), 0.004)
    def board(p):
        x, y, z = p
        return both(rect(x, z, 0.38, 0.008, 0.002), slab(y, -0.41, -0.3))
    return [("shell", shell, "#a3a3a8", 0.5, 1), ("board", board, "#2d5a36", 0.4, 0)]
