from formen import *

PRINTS = [("logo", "y", (-0.43, 0.72), 0.60, 0.150, 0), ("dots", "y", (0.57, -0.62), 0.28, 0.18, 0), ("power", "y", (-0.55, 0.285), 0.21, 0.05, 0),
             ("reset", "y", (0.55, 0.285), 0.21, 0.05, 0), ("eject", "y", (0.0, 0.20), 0.2, 0.05, 0), ("one", "z", (-0.655, 0.235), 0.07, 0.07, 0), ("two", "z", (0.655, 0.235), 0.07, 0.07, 0)]

def parts():
    light, dark, black, knob = "#c6c5ca", "#85878d", "#3a3b40", "#74777f"
    plate = "#d3d0c9"
    # Höhe der Oberseite: Mitte erhaben, vorn abfallend.
    def roof(x, z):
        return 0.685 - 0.10 * ss(0.44, 1.21, z) ** 1.1 - 0.012 * (x / 0.8) ** 2
    def shoulder(z):
        return 0.638 - 0.075 * ss(0.44, 1.21, z)
    def shell(p):
        x, y, z = p
        plan = rect(x, z, 1.0, 1.21, 0.13)
        low = both(both(plan + 0.02 + 0.03 * ss(0.3, 0.0, y), -y, 0.03), y - 0.37, 0.012)
        high = both(plan, slab(y, 0.33, 9) , 0.02)
        high = both(high, y - shoulder(z), 0.07)
        d = join(low, high, 0.0)
        mid = both(both(rect(x, z, 0.80, 1.185, 0.05), y - roof(x, z), 0.028), 0.4 - y)
        d = join(d, mid, 0.012)
        d = groove(d, np.where(y > 0.5, np.abs(x) - 0.806, 1), 0.007, 0.012)
        # Mulde für das dunkle Feld und die Schilder vorn
        top = y - roof(x, z)
        d = cut(d, both(rect(x, z + 0.20, 0.785, 0.625, 0.11), -top - 0.10), 0.004)
        d = cut(d, both(rect(x, y - 0.235, 0.765, 0.112, 0.11), 1.09 - z), 0.006)
        # Betriebslampe
        d = cut(d, both(rect(x - 0.53, z - 0.92, 0.05, 0.016, 0.016), -top - 0.02), 0.004)
        # Lüftung an den Seiten und hinten
        rib = np.abs(np.mod(z + 0.02, 0.055) - 0.0275) - 0.011
        d = cut(d, both(both(rib, rect(z + 0.55, y - 0.2, 0.42, 0.075, 0.01)), 0.93 - np.abs(x)), 0.004)
        back = np.minimum(rect(x - 0.45, y - 0.3, 0.26, 0.10, 0.02), hyp(x + 0.35, y - 0.3) - 0.07)
        return cut(d, both(back, z + 1.15), 0.006)
    def feet(p):
        x, y, z = p
        return both(hyp(np.abs(x) - 0.78, np.abs(z) - 0.95) - 0.09, slab(y, -0.02, 0.05), 0.008)
    def field(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(both(rect(x, z + 0.20, 0.778, 0.618, 0.105), top - 0.012, 0.014), -top - 0.11)
        slot = rect(x, z + 0.30, 0.61, 0.088, 0.05)
        d = cut(d, both(slot, -top - 0.03), 0.014)
        for cx, w in ((-0.55, 0.16), (0.55, 0.16)):
            d = cut(d, both(rect(x - cx, z - 0.21, w + 0.012, 0.15, 0.035), -top - 0.10), 0.004)
        d = cut(d, both(rect(x, z - 0.20, 0.292, 0.142, 0.05), -top - 0.04), 0.008)
        return d
    def flap(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(both(rect(x, z + 0.30, 0.60, 0.082, 0.045), top + 0.012 + 0.10 * np.abs(z + 0.30), 0.006), -top - 0.08)
        for k in (-1, 1):
            d = cut(d, both(rect(x - k * 0.52, z + 0.30, 0.006, 0.05), -top - 0.03), 0.003)
        return d
    def frames(p):
        x, y, z = p
        top = y - roof(x, z)
        q = rect(np.abs(x) - 0.55, z - 0.21, 0.168, 0.146, 0.034)
        return both(both(cut(q, q + 0.017), top - 0.017, 0.005), -top - 0.06)
    def pits(p):
        x, y, z = p
        top = y - roof(x, z)
        left = both(rect(x + 0.55, z - 0.21, 0.152, 0.13, 0.02), slab(top, -0.09, -0.035))
        right = both(rect(x - 0.55, z - 0.21, 0.152, 0.13, 0.02), slab(top, -0.09, 0.004), 0.008)
        right = cut(right, both(hyp(x - 0.55, (z - 0.21)) - 0.42, 0.045 - (top + 0.05 + 0.25 * (z - 0.21) ** 2)), 0.0)
        return np.minimum(left, right)
    def slider(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(rect(x + 0.55, z - 0.16, 0.138, 0.062, 0.02), slab(top, -0.09, 0.012), 0.012)
        ridge = hyp(top - 0.022, z - 0.17) - 0.026
        return join(d, both(ridge, np.abs(x + 0.55) - 0.132, 0.012), 0.012)
    def eject(p):
        x, y, z = p
        top = y - roof(x, z)
        lift = 0.055 - 0.02 * ss(0.1, 0.34, z) - 0.05 * (x / 0.55) ** 2 * 0.3
        return both(both(rect(x, z - 0.20, 0.28, 0.13, 0.045), top - lift, 0.03), -top - 0.08)
    def ports(p):
        x, y, z = p
        d = both(rect(x, y - 0.235, 0.755, 0.102, 0.10), slab(z, 1.12, 1.182), 0.006)
        for cx in (-0.33, 0.33):
            d = cut(d, both(rect(x - cx, y - 0.235, 0.205, 0.056, 0.03), 1.13 - z), 0.006)
        return groove(d, hyp(np.abs(x) - 0.655, y - 0.235) - 0.055, 0.005, 0.006)
    def plugs(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for cx in (-0.33, 0.33):
            for a, b in ((-0.18, 0.045), (0.06, 0.18)):
                d = np.minimum(d, both(rect(x - cx - (a + b) / 2, y - 0.235, (b - a) / 2, 0.036, 0.016), slab(z, 1.10, 1.165), 0.004))
            for i in range(7):
                at = -0.146 + i * 0.0515 + (0.016 if i > 3 else 0)
                d = cut(d, both(hyp(x - cx - at, y - 0.235) - 0.014, 1.12 - z), 0.002)
        return d
    def lamp(p):
        x, y, z = p
        top = y - roof(x, z)
        return both(rect(x - 0.53, z - 0.92, 0.046, 0.012, 0.012), slab(top, -0.05, -0.006), 0.003)
    return [("shell", shell, light, 0.5, 1), ("feet", feet, "#4a4a4e", 0.8, 0), ("field", field, dark, 0.52, 1), ("flap", flap, "#5d6067", 0.45, 1),
            ("frames", frames, light, 0.45, 0), ("pits", pits, black, 0.45, 1), ("slider", slider, "#55585f", 0.4, 0), ("eject", eject, knob, 0.42, 1),
            ("ports", ports, plate, 0.45, 0), ("plugs", plugs, "#9c9da3", 0.5, 0), ("lamp", lamp, "#7a2320", 0.2, 0)]
