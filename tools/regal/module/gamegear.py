from formen import *

# Größer als in echt, damit man es vom Sofa aus erkennt.
BOUNDS, FACES = ((-0.6, 0.6), (-0.55, 0.55), (-0.14, 0.14)), 18000
PRINTS = [("label", "z", (0.0, 0.055), 0.78, 0.53, 0, {"color": "#ffffff"})]

def parts():
    def shell(p):
        x, y, z = p
        d = both(rect(x, y, 0.492, 0.455, 0.025), np.abs(z) - 0.064, 0.012)
        # Oben läuft ein erhabener Griff um den Aufkleber, seitlich endet er auf halber Höhe.
        arch = both(rect(x, y + 0.20, 0.418, 0.545, 0.060), np.abs(x) - 0.418)
        rim = both(both(rect(x, y - 0.262, 0.505, 0.200, 0.030), -arch, 0.006), np.abs(z) - 0.088, 0.016)
        d = join(d, rim, 0.008)
        for i in range(3):
            d = groove(d, np.where((z > 0) & (np.abs(x) < 0.25), y - 0.385 - i * 0.022, 1), 0.005, 0.007)
        d = pocket(d, rect(x, y - 0.055, 0.398, 0.273, 0.018), z, 0.058, 0.003)
        d = pocket(d, rect(x, y + 0.335, 0.190, 0.050, 0.050), z, 0.054, 0.005)
        d = groove(d, z + 0.012, 0.0025, 0.006)
        return cut(d, both(rect(x, z, 0.37, 0.040, 0.006), y + 0.385), 0.004)
    def board(p):
        x, y, z = p
        return both(rect(x, z, 0.35, 0.008, 0.002), slab(y, -0.435, -0.335))
    return [("shell", shell, "#1b1b1e", 0.42, 1), ("board", board, "#2d5a36", 0.4, 0)]
