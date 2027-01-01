from formen import *

# Größer als in echt, damit man es vom Sofa aus erkennt.
BOUNDS, FACES = ((-0.64, 0.64), (-0.42, 0.42), (-0.14, 0.14)), 14000
PRINTS = [("label", "z", (0.0, -0.075), 0.86, 0.44, 0, {"color": "#ffffff"}), ("word", "z", (0.0, 0.253), 0.62, 0.050, 0, {"text": "GAME BOY ADVANCE", "color": "#9a9aa2"})]

def parts():
    def shell(p):
        x, y, z = p
        # Oben der breitere, dickere Griff
        d = both(rect(x, y + 0.04, 0.525, 0.31, 0.03), np.abs(z) - 0.062, 0.012)
        grip = both(both(np.abs(x) - 0.570 + 0.10 * (y - 0.25) ** 2, slab(y, 0.145, 0.345 - 0.05 * x ** 2), 0.03), np.abs(z) - 0.080, 0.016)
        d = join(d, grip, 0.006)
        d = pocket(d, rect(x, y + 0.075, 0.445, 0.232, 0.02), z, 0.056, 0.002)
        # Zwischen Griff und Aufkleber ein flaches Feld für den Schriftzug
        d = pocket(d, rect(x, y - 0.253, 0.400, 0.040, 0.040), z, 0.074, 0.004)
        d = groove(d, z + 0.012, 0.0025, 0.005)
        return cut(d, both(rect(x, z, 0.45, 0.030, 0.004), y + 0.30), 0.003)
    def board(p):
        x, y, z = p
        return both(rect(x, z, 0.43, 0.007, 0.002), slab(y, -0.335, -0.25))
    return [("shell", shell, "#37373d", 0.42, 1), ("board", board, "#2d5a36", 0.4, 0)]
