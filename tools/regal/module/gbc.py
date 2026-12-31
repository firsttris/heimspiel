from formen import *

# Größer als in echt, damit man es vom Sofa aus erkennt.
BOUNDS, FACES = ((-0.56, 0.56), (-0.62, 0.62), (-0.12, 0.12)), 16000
PRINTS = [("label", "z", (0.0, -0.085), 0.76, 0.66, 0, {"color": "#ffffff"}), ("word", "z", (0.0, 0.405), 0.60, 0.055, 0, {"text": "GAME BOY COLOR", "color": "#8d8c98"})]

def parts():
    def shell(p):
        x, y, z = p
        d = both(rect(x, y, 0.50, 0.565, 0.028), np.abs(z) - 0.066, 0.012)
        d = cut(d, both(0.462 - x, 0.505 - y), 0.006)     # die Kerbe oben rechts
        # Oben Griffrillen an beiden Seiten
        for i in range(5):
            d = groove(d, np.where((z > -0.02) & (np.abs(x) > 0.375), y - 0.485 + i * 0.038, 1), 0.007, 0.010)
        d = pocket(d, rect(x, y - 0.405, 0.345, 0.060, 0.060), z, 0.056, 0.005)
        d = pocket(d, rect(x, y + 0.085, 0.395, 0.345, 0.02), z, 0.060, 0.002)
        d = pocket(d, poly(x, y, [(-0.055, -0.475), (0.055, -0.475), (0.0, -0.525)]), z, 0.058, 0.002)
        d = groove(d, z + 0.012, 0.0025, 0.005)
        return cut(d, both(rect(x, z, 0.42, 0.030, 0.004), y + 0.50), 0.003)
    def board(p):
        x, y, z = p
        return both(rect(x, z, 0.40, 0.007, 0.002), slab(y, -0.545, -0.45))
    return [("shell", shell, "#2c2b33", 0.42, 1), ("board", board, "#2d5a36", 0.4, 0)]
