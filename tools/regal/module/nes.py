from formen import *

BOUNDS, FACES = ((-0.68, 0.68), (-0.74, 0.74), (-0.13, 0.13)), 18000
PRINTS = [("label", "z", (0.135, 0.235), 0.72, 0.80, 0, {"color": "#ffffff"})]

def parts():
    def shell(p):
        x, y, z = p
        # Unten ein Stück schmaler, dort steckt es im Gerät
        w = np.where(y < -0.42, 0.565, 0.60)
        d = both(both(np.abs(x) - 0.60, np.abs(y) - 0.67, 0.012), np.abs(z) - 0.083, 0.010)
        d = cut(d, both(0.565 - np.abs(x), y + 0.42), 0.006)
        # Links das gerippte Feld, darin oben die Griffmulde
        d = pocket(d, both(rect(x + 0.385, y - 0.0, 0.115, 0.80), -0.66 - y), z, 0.072, 0.003)
        d = groove(d, np.where((z > 0) & (np.abs(x + 0.385) < 0.112) & (y < 0.47), np.mod(y, 0.034) - 0.017, 1), 0.0065, 0.012)
        d = pocket(d, rect(x + 0.385, y - 0.57, 0.112, 0.075, 0.004), z, 0.035, 0.006)
        d = pocket(d, rect(x - 0.135, y - 0.235, 0.368, 0.408, 0.012), z, 0.079, 0.002)
        arrow = poly(x, y, [(0.085, -0.31), (0.185, -0.31), (0.135, -0.40)])
        d = pocket(d, arrow, z, 0.074, 0.002)
        for a, b in ((-0.54, 0.62), (0.555, 0.62), (0.53, -0.60), (0.135, -0.235)):
            d = pocket(d, hyp(x - a, y - b) - 0.022, z, 0.055, 0.003)
        d = groove(d, z + 0.0, 0.0025, 0.005)
        return cut(d, both(rect(x, z, 0.50, 0.050, 0.004), y + 0.56), 0.004)
    def board(p):
        x, y, z = p
        return both(rect(x, z, 0.47, 0.008, 0.002), slab(y, -0.63, -0.5))
    return [("shell", shell, "#88888a", 0.55, 1), ("board", board, "#2d5a36", 0.4, 0)]
