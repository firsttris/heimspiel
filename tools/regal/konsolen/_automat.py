"""Ein Spielautomat als Miniatur, etwa 1:9."""
from formen import *

BOUNDS, FACES = ((-0.6, 0.6), (-0.05, 2.1), (-0.75, 0.75)), 16000
FORM = [(-0.44, 0.0), (0.30, 0.0), (0.30, 0.66), (0.47, 0.80), (0.47, 0.88), (0.10, 0.99), (-0.04, 1.44), (0.21, 1.53), (0.27, 1.60), (0.27, 1.87), (0.20, 1.92), (-0.44, 1.92)]
PRINTS = [("logo", "z", (0.0, 1.735), 0.60, 0.19, 0, {"color": "#fff7e6"}), ("coin", "z", (0.0, 0.52), 0.16, 0.030, 0, {"text": "INSERT COIN", "color": "#d9d9dc"})]

def automat(side, trim, front, sign):
    def cheeks(p):
        x, y, z = p
        d = both(poly(z, y, FORM) - 0.022, slab(np.abs(x), 0.375, 0.415), 0.004)
        return d
    def edge(p):
        x, y, z = p
        return both(ring(poly(z, y, FORM) - 0.024, 0.0055), slab(np.abs(x), 0.380, 0.410), 0.003)
    def core(p):
        x, y, z = p
        d = both(poly(z, y, FORM) + 0.018, np.abs(x) - 0.38)
        # Schacht für den Bildschirm, schräg nach hinten
        v, w = turn(y - 1.20, -(z - 0.03), 17)
        d = cut(d, both(rect(x, y - 0.32, 0.17, 0.24, 0.01), 0.262 - z), 0.004)
        for a in (-0.17, 0.17):
            for i in range(5):
                d = cut(d, both(rect(x - a, z - 0.06 - i * 0.022, 0.07, 0.005, 0.005), slab(y, 1.40, 1.56)), 0.001)
        return d
    def bezel(p):
        x, y, z = p
        v, w = turn(y - 1.215, -(z - 0.035), 17.3)
        w = -w
        d = rise(rect(x, v, 0.372, 0.225, 0.004), w, -0.05, 0.008, 0.003)
        return cut(d, both(rect(x, v, 0.272, 0.185, 0.03), -0.006 - w), 0.006)
    def screen(p):
        x, y, z = p
        v, w = turn(y - 1.215, -(z - 0.035), 17.3)
        w = -w
        return rise(rect(x, v, 0.268, 0.181, 0.028), w, -0.05, 0.004 - 0.10 * (x ** 2 + v ** 2), 0.004)
    def panel(p):
        x, y, z = p
        a, b = turn(z - 0.285, y - 0.935, -16.6)
        d = rise(rect(x, a, 0.372, 0.18, 0.006), b, -0.04, 0.0, 0.004)
        return d
    def on_panel(p):
        x, y, z = p
        a, b = turn(z - 0.285, y - 0.935, -16.6)
        return x, a, b
    def sticks(p):
        x, a, b = on_panel(p)
        return least(*[least(both(hyp(x - c, a) - 0.0095, slab(b, -0.02, 0.10)), rise(hyp(x - c, a) - 0.030, b, -0.02, 0.006, 0.003)) for c in (-0.27, 0.10)])
    def ball(k):
        def f(p):
            x, a, b = on_panel(p)
            return np.sqrt((x - (-0.27, 0.10)[k]) ** 2 + a ** 2 + (b - 0.115) ** 2) - 0.031
        return f
    def buttons(k):
        def f(p):
            x, a, b = on_panel(p)
            c = (-0.175, 0.195)[k]
            q = [rise(hyp(x - c - i * 0.058, a - j * 0.058 + 0.025 + 0.012 * i) - 0.021, b, -0.02, 0.014, 0.005) for i in range(3) for j in range(2)]
            return least(*q)
        return f
    def starts(p):
        x, a, b = on_panel(p)
        return least(*[rise(hyp(x - c, a + 0.135) - 0.015, b, -0.02, 0.012, 0.004) for c in (-0.05, 0.05)])
    def door(p):
        x, y, z = p
        d = rise(rect(x, y - 0.32, 0.162, 0.232, 0.008), z, 0.2, 0.278, 0.005)
        d = groove(d, rect(x, y - 0.215, 0.135, 0.02 + 0.09, 0.006), 0.003, 0.006)
        return pocket(d, rect(x, y - 0.155, 0.055, 0.035, 0.006), z, 0.25, 0.004)
    def slots(p):
        x, y, z = p
        return rise(rect(np.abs(x) - 0.055, y - 0.42, 0.030, 0.042, 0.005), z, 0.2, 0.288, 0.004)
    def marquee(p):
        x, y, z = p
        return rise(rect(x, y - 1.735, 0.368, 0.122, 0.004), z, 0.15, 0.262, 0.003)
    return [("cheeks", cheeks, side, 0.32, 0), ("edge", edge, trim, 0.35, 0), ("core", core, "#111114", 0.45, 1), ("bezel", bezel, "#0b0b0e", 0.25, 0),
            ("screen", screen, "#262c33", 0.06, 0), ("panel", panel, front, 0.35, 0), ("sticks", sticks, "#b9bbc0", 0.25, 0), ("ball1", ball(0), "#c9231d", 0.15, 0), ("ball2", ball(1), "#2356c9", 0.15, 0),
            ("buttons1", buttons(0), "#d8342a", 0.2, 0), ("buttons2", buttons(1), "#2b63d6", 0.2, 0), ("starts", starts, "#e9e9ec", 0.2, 0),
            ("door", door, "#1d1e21", 0.35, 0), ("slots", slots, "#e2571a", 0.2, 0), ("marquee", marquee, sign, 0.15, 0)]
