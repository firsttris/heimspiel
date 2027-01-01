from formen import *

BOUNDS, FACES = ((-0.62, 0.62), (-0.42, 0.42), (-0.14, 0.14)), 16000
PRINTS = [("label", "z", (0.0, 0.205), 1.00, 0.225, 0, {"color": "#ffffff"})]

def parts():
    def shell(p):
        x, y, z = p
        # Oben der Streifen mit dem Aufkleber, etwas schmaler; darunter Rillen rundum, dann die glatte Fläche
        d = both(rect(x, y, 0.545 - 0.010 * ss(0.05, 0.09, y), 0.345, 0.014), np.abs(z) - 0.082 + 0.008 * ss(0.05, 0.09, y), 0.008)
        d = pocket(d, rect(x, y - 0.205, 0.506, 0.118, 0.008), z, 0.071, 0.002)
        for i in range(4):
            d = groove(d, np.where(z > -0.079, y - 0.068 + i * 0.019, 1), 0.0045, 0.008)
        # Unten an den Ecken abgesetzt, damit es nur richtig herum passt
        d = cut(d, both(both(0.475 - np.abs(x), y + 0.318), z), 0.003)
        return cut(d, both(rect(x, z, 0.450, 0.050, 0.006), y + 0.25), 0.004)
    def board(p):
        x, y, z = p
        return both(rect(x, z, 0.40, 0.008, 0.002), slab(y, -0.325, -0.225))
    return [("shell", shell, "#1b1b1e", 0.40, 1), ("board", board, "#2d5a36", 0.4, 0)]
