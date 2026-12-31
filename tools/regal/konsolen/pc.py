"""Ein Rechner mit Laufwerk; in ihn wandern die Spiele aus den Stores."""
from formen import *

BOUNDS, FACES = ((-1.0, 1.0), (-0.05, 2.45), (-1.15, 1.2)), 24000
H, Y = 2.38, 2.06                                      # Höhe des Gehäuses, Mitte des Laufwerks
MOVE = {"slide": 1.2, "cut": ("shell", "bezel"), "whole": ("tray", "plate"), "lid": lambda p: rect(p[0], p[1] - Y, 0.67, 0.09),
        "bay": lambda p: both(rect(p[0], p[1] - Y + 0.005, 0.655, 0.058), -0.40 - p[2])}

def parts():
    def shell(p):
        x, y, z = p
        d = both(rect(x, z, 0.90, 1.05, 0.05), slab(y, 0.07, H), 0.025)
        d = groove(d, np.where(z < 0.9, np.abs(z - 0.86), 1), 0.004, 0.012)
        # Vorn sitzen Laufwerk und Gitter in flachen Feldern.
        d = cut(d, both(rect(x, y - Y, 0.745, 0.215, 0.012), 1.0 - z), 0.004)
        d = cut(d, both(rect(x, y - 0.98, 0.745, 0.76, 0.03), 1.0 - z), 0.004)
        # Rechts eine Scheibe
        return cut(d, both(rect(z + 0.10, y - 1.22, 0.82, 0.98, 0.04), 0.888 - x), 0.004)
    def glass(p):
        x, y, z = p
        return both(both(rect(z + 0.10, y - 1.22, 0.812, 0.972, 0.035), slab(x, 0.5, 0.896)), 0.0 - x, 0.004)
    def mesh(p):
        x, y, z = p
        d = rise(rect(x, y - 0.98, 0.737, 0.752, 0.024), z, 0.9, 1.028, 0.006)
        row = np.floor(y / 0.052)
        u = np.mod(x + 0.03 * np.mod(row, 2), 0.06) - 0.03
        v = np.mod(y, 0.052) - 0.026
        return cut(d, both(both(hexa(u, v, 0.019), rect(x, y - 0.98, 0.69, 0.70, 0.02)), 1.005 - z), 0.002)
    def bezel(p):
        x, y, z = p
        d = rise(rect(x, y - Y, 0.737, 0.207, 0.010), z, 0.6, 1.040, 0.006)
        d = cut(d, both(rect(x, y - Y, 0.685, 0.105, 0.008), 1.022 - z), 0.003)
        return cut(d, both(rect(x - 0.60, y - Y + 0.155, 0.045, 0.018, 0.006), 1.03 - z), 0.002)
    def tray(p):
        x, y, z = p
        return rise(rect(x, y - Y, 0.678, 0.098, 0.006), z, 1.024, 1.050, 0.005)
    def knob(p):
        x, y, z = p
        return both(hyp(x - 0.62, z - 0.86) - 0.070, slab(y, H - 0.05, H + 0.012), 0.006)
    def lamp(p):
        x, y, z = p
        return both(ring(hyp(x - 0.62, z - 0.86) - 0.084, 0.006), slab(y, H - 0.02, H + 0.004), 0.002)
    def feet(p):
        x, y, z = p
        return rise(rect(np.abs(x) - 0.66, np.abs(z) - 0.80, 0.14, 0.10, 0.03), y, 0, 0.10, 0.010)
    black = "#1b1c1f"
    return [("shell", shell, black, 0.42, 1), ("glass", glass, "#0b0c10", 0.05, 0), ("mesh", mesh, "#141518", 0.45, 0), ("bezel", bezel, "#17181b", 0.35, 0), ("tray", tray, "#1d1e22", 0.3, 0),
            ("plate", drawer((-0.645, 0.645), (Y - 0.035, Y + 0.010), (-0.22, 1.03), (0.0, 0.40)), "#202125", 0.4, 0), ("knob", knob, "#2a2b30", 0.3, 0), ("lamp", lamp, "#3f7fb8", 0.2, 0), ("feet", feet, "#0c0c0d", 0.8, 0)]
