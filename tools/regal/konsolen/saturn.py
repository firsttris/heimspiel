from formen import *

BOUNDS, FACES = ((-1.4, 1.4), (-0.05, 0.9), (-1.25, 1.25)), 24000
WHITE = "#c9cace"
PRINTS = [("logo", "y", (0.0, 0.02), 0.62, 0.10, 0, {"color": WHITE}), ("sega", "y", (-1.02, 0.66), 0.24, 0.065, 0, {"text": "SEGA", "color": WHITE}),
          ("power", "y", (-0.52, 0.80), 0.17, 0.030, 0, {"text": "POWER", "color": "#97989d"}), ("access", "y", (0.52, 0.80), 0.19, 0.030, 0, {"text": "ACCESS", "color": "#97989d"}), ("open", "y", (0.0, 0.86), 0.11, 0.030, 0, {"text": "OPEN", "color": "#97989d"})]

def plan(x, z):
    return both(hyp(x * 0.93, z + 0.02) - 0.80, np.abs(z + 0.02) - 0.71, 0.22)
MOVE = {"pivot": (0, 0.58, -0.70), "turn": -62, "split": ("shell",), "whole": ("bump",),
        "lid": lambda p: both(plan(p[0], p[2]) + 0.004, 0.545 - p[1]), "bay": lambda p: both(plan(p[0], p[2]), 0.38 - p[1])}

def parts():
    def roof(x, z):
        return 0.66 - 0.05 * ss(-0.3, 1.1, z) - 0.06 * ss(0.85, 1.3, np.abs(x)) - 0.02 * ss(0.3, 1.1, -z)
    def lid(x, z):
        """Rund, oben und unten etwas flacher."""
        return both(hyp(x * 0.93, z + 0.02) - 0.80, np.abs(z + 0.02) - 0.71, 0.22)
    def shell(p):
        x, y, z = p
        plan = rect(x, z, 1.30, 1.13, 0.07) + 0.03 * ss(0.33, 0.66, y)
        d = both(both(plan, y - roof(x, z), 0.055), 0.30 - y, 0.012)
        # Unterteil: tritt vorn zwischen den Füßen zurück
        low = both(rect(x, z, 1.285, 1.115, 0.06), slab(y, 0.05, 0.31), 0.02)
        low = cut(low, both(np.abs(x) - 0.74 - 0.3 * (0.3 - y), 1.05 - z), 0.02)
        d = np.minimum(d, low)
        top = y - roof(x, z)
        d = groove(d, np.where(y > 0.5, lid(x, z), 1), 0.009, 0.022)
        d = cut(d, both(rect(x, z + 0.93, 0.50, 0.085, 0.02), -top - 0.05), 0.010)
        for a in (-0.92, 0.92):
            d = cut(d, both(hyp((x - a) / 1.7, z - 0.80) - 0.066, -top - 0.018), 0.004)
        d = cut(d, both(rect(x, z - 0.93, 0.13, 0.040, 0.040), -top - 0.018), 0.004)
        rib = np.abs(np.mod(z, 0.095) - 0.0475) - 0.018
        d = cut(d, both(both(rib, rect(z + 0.10, y - 0.47, 0.62, 0.065, 0.0)), 1.20 - np.abs(x)), 0.005)
        for a in (-0.36, 0.36):
            d = cut(d, both(rect(x - a, y - 0.18, 0.165, 0.056, 0.012), 0.99 - z), 0.004)
        return d
    def bump(p):
        """Der Deckel wölbt sich in der Mitte."""
        x, y, z = p
        q = lid(x, z)
        h = roof(x, z) + 0.032 * ss(-0.03, -0.14, q)
        return both(both(q + 0.012, y - h, 0.008), 0.5 - y)
    def flap(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(rect(x, z + 0.93, 0.49, 0.075, 0.014), slab(top, -0.12, -0.014), 0.006)
        return groove(d, np.abs(x) - 0.40, 0.004, 0.01)
    def knobs(p):
        x, y, z = p
        top = y - roof(x, z)
        d = least(*[both(hyp((x - a) / 1.7, z - 0.80) - 0.060, slab(top, -0.06, 0.014), 0.010) for a in (-0.92, 0.92)])
        return np.minimum(d, both(rect(x, z - 0.93, 0.122, 0.033, 0.033), slab(top, -0.06, 0.010), 0.008))
    def ports(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for a in (-0.36, 0.36):
            q = rise(rect(x - a, y - 0.18, 0.155, 0.046, 0.008), z, 0.9, 1.035, 0.004)
            q = pocket(q, rect(x - a, y - 0.18, 0.130, 0.024, 0.006), z, 0.99, 0.003)
            d = np.minimum(d, q)
        return d
    def pins(p):
        x, y, z = p
        a = np.abs(x) - 0.36
        return both(both(np.abs(np.mod(a, 0.026) - 0.013) - 0.007, rect(a, y - 0.172, 0.115, 0.006)), slab(z, 0.95, 1.012))
    def lamps(p):
        x, y, z = p
        return both(rect(np.abs(x) - 0.70, z - 0.86, 0.022, 0.008, 0.004), slab(y - roof(x, z), -0.03, 0.002), 0.002)
    black = "#1c1c1f"
    return [("well", well(0.0, -0.02, 0.38, 0.64), "#141416", 0.45, 0), ("shell", shell, black, 0.42, 1), ("bump", bump, "#1a1a1d", 0.30, 1), ("flap", flap, "#141416", 0.4, 0), ("knobs", knobs, "#2b2b2f", 0.3, 0),
            ("ports", ports, "#0c0c0e", 0.4, 0), ("pins", pins, "#b58a3a", 0.3, 0), ("lamps", lamps, "#2f7a3a", 0.2, 0)]
