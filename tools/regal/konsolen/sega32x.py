from formen import *
from _md2 import md2

BOUNDS, FACES = ((-1.2, 1.2), (-0.05, 1.05), (-1.1, 1.1)), 24000
ZC = -0.36
def dome(x, z):
    return 0.96 - 0.17 * ss(-0.05, 0.60, z - ZC) ** 1.1 - 0.07 * ss(0.5, 1.0, np.abs(x)) ** 1.5 - 0.03 * ss(0.1, 0.5, -(z - ZC))
PRINTS = [("logo", "y", (0.0, 0.0), 0.34, 0.12, 0, {"color": "#e2e2e6"}), ("sega", "y", (0.0, 0.42), 0.26, 0.075, 0, {"text": "SEGA", "color": "#d5d6da"})]

def parts():
    def plan(x, z):
        return both(np.abs(x) - 0.95 + 0.07 * ((z - ZC) / 0.5) ** 2, np.abs(z - ZC - 0.02) - 0.58 + 0.11 * (x / 0.95) ** 2, 0.16)
    def cap(p):
        x, y, z = p
        low = 0.60 + 0.02 * np.cos(x * 3) * ss(0.2, 0.5, z - ZC)
        d = both(both(plan(x, z), y - dome(x, z), 0.07), (low - y), 0.05)
        top = y - dome(x, z)
        # Geschwungene Stufe um den Schacht
        wave = z - ZC - 0.17 - 0.10 * np.cos(np.clip(x / 0.62, -1, 1) * np.pi)
        d = cut(d, both(both(both(wave, np.abs(x) - 0.60, 0.08), -(z - ZC) - 0.36, 0.05), -top - 0.022), 0.012)
        d = cut(d, both(rect(x, z - ZC + 0.10, 0.44, 0.075, 0.03), -top - 0.05), 0.01)
        d = groove(d, y - 0.70, 0.005, 0.010)
        rib = np.abs(np.mod(z, 0.05) - 0.025) - 0.011
        return cut(d, both(both(rib, rect(np.abs(x) - 0.76, z - ZC + 0.05, 0.06, 0.20, 0.0)), -top - 0.05), 0.003)
    def flap(p):
        x, y, z = p
        top = y - dome(x, z)
        d = both(rect(x, z - ZC + 0.10, 0.43, 0.065, 0.025), slab(top, -0.12, -0.030 - 0.2 * np.abs(z - ZC + 0.10)), 0.006)
        return groove(d, z - ZC + 0.10, 0.004, 0.02)
    def neck(p):
        x, y, z = p
        return rise(rect(x, z - ZC, 0.60 , 0.40, 0.25) - 0.06 * ss(0.56, 0.48, y), y, 0.47, 0.64, 0.01)
    return [("cap", cap, "#1a1b1e", 0.24, 0), ("flap32", flap, "#121315", 0.4, 0), ("neck", neck, "#17181a", 0.45, 1), *md2(0.0, 0.0)]
