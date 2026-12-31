"""Eine Diskette, 3,5 Zoll."""
from formen import *

BOUNDS, FACES = ((-0.55, 0.55), (-0.55, 0.55), (-0.06, 0.06)), 14000
PRINTS = [("label", "z", (0.0, 0.135), 0.72, 0.52, 0, {"color": "#ffffff"})]

def parts():
    # Der Aufkleber sitzt oben, der Metallschieber unten.
    def shell(p):
        x, y, z = p
        plan = both(rect(x, y, 0.47, 0.49, 0.018), 0.7071 * (-x - y) - 0.655, 0.004)
        d = both(plan, np.abs(z) - 0.020, 0.005)
        d = pocket(d, rect(x, y - 0.135, 0.375, 0.275, 0.015), z, 0.017, 0.0015)
        d = pocket(d, rect(x - 0.045, y + 0.33, 0.325, 0.180, 0.006), z, 0.013, 0.002)
        for s in (-1, 1):
            d = cut(d, rect(x - s * 0.415, y - 0.415, 0.022, 0.022, 0.002), 0.002)
        return d
    def shutter(p):
        x, y, z = p
        d = both(rect(x - 0.02, y + 0.335, 0.215, 0.168, 0.004), np.abs(z) - 0.0215, 0.002)
        return cut(d, rect(x - 0.105, y + 0.335, 0.055, 0.125, 0.004), 0.002)
    def film(p):
        x, y, z = p
        return both(rect(x, y + 0.33, 0.30, 0.14, 0.0), np.abs(z) - 0.004)
    return [("shell", shell, "#23262e", 0.4, 1), ("shutter", shutter, "#b9bcc2", 0.25, 0), ("film", film, "#2a1d16", 0.25, 0)]
