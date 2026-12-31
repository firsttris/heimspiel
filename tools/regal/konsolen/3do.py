from formen import *

BOUNDS, FACES = ((-1.45, 1.45), (-0.05, 1.0), (-1.25, 1.25)), 24000
PRINTS = [("logo", "y", (0.0, 0.10), 0.62, 0.20, 0, {"color": "#8f9095"}), ("maker", "z", (-0.10, 0.565), 0.34, 0.052, 0, {"text": "Panasonic", "color": "#c4a462"}),
          ("access", "z", (0.72, 0.29), 0.13, 0.026, 0, {"text": "ACCESS", "color": "#8f9095"}), ("ready", "z", (-0.72, 0.29), 0.12, 0.026, 0, {"text": "READY", "color": "#8f9095"})]

MOVE = {"slide": 1.24, "cut": ("shell",), "whole": ("tray", "plate"), "lid": lambda p: np.maximum(rect(p[0] + 0.02, p[1] - 0.545, 0.69, 0.115), 1.03 - p[2]),
        "bay": lambda p: both(rect(p[0] + 0.02, p[1] - 0.545, 0.66, 0.095), -0.45 - p[2])}

def parts():
    corner = lambda x, z: hyp(np.abs(x) - 1.02, np.abs(z) - 0.84)
    def shell(p):
        x, y, z = p
        d = both(rect(x, z, 1.23, 1.05, 0.06), slab(y, 0.09, 0.70), 0.02)
        # Vier dicke runde Säulen mit senkrechten Rillen
        a = np.arctan2(np.abs(z) - 0.84, np.abs(x) - 1.02)
        r = corner(x, z)
        post = both(r - 0.30 + 0.010 * (np.abs(np.mod(a, 0.17) - 0.085) < 0.014), slab(y, 0.03, 0.735 ), 0.035)
        d = join(d, post, 0.01)
        d = cut(d, both(rect(x + 0.02, y - 0.545, 0.69, 0.115, 0.008), 1.03 - z), 0.004)
        d = groove(d, np.where((np.abs(x) < 0.72) | (r > 0.31), y - 0.375, 1), 0.006, 0.012)
        d = cut(d, both(rect(x - 0.42, y - 0.165, 0.17, 0.048, 0.008), 1.0 - z), 0.004)
        return cut(d, both(hyp(x + 0.42, y - 0.165) - 0.03, 1.0 - z), 0.003)
    def top(p):
        x, y, z = p
        plan = both(rect(x, z, 1.12, 0.97, 0.10), 0.7071 * (np.abs(x) - 1.12 + np.abs(z) - 0.97) + 0.11, 0.05)
        d = both(plan, slab(y, 0.65, 0.815), 0.035)
        return d
    def tray(p):
        x, y, z = p
        d = rise(rect(x + 0.02, y - 0.545, 0.683, 0.108, 0.006), z, 1.005, 1.062, 0.008)
        return groove(d, np.where(z > 1.0, y - 0.462, 1), 0.004, 0.008)
    def bars(p):
        x, y, z = p
        r = corner(x, z)
        return both(both(r - 0.308, slab(y, 0.455, 0.495)), 1.02 - z, 0.008)
    def port(p):
        x, y, z = p
        q = rise(rect(x - 0.42, y - 0.165, 0.135, 0.032, 0.008), z, 0.8, 1.035, 0.004)
        return pocket(q, rect(x - 0.42, y - 0.165, 0.115, 0.014, 0.004), z, 0.99, 0.002)
    def lamps(p):
        x, y, z = p
        return rise(rect(np.abs(x) - 0.72, y - 0.325, 0.020, 0.008, 0.003), z, 0.9, 1.052, 0.001)
    black = "#26272a"
    return [("plate", drawer((-0.655, 0.615), (0.485, 0.525), (-0.25, 1.04), (-0.02, 0.38)), "#1a1b1d", 0.4, 0), ("shell", shell, black, 0.46, 1), ("top", top, "#2a2b2e", 0.6, 1), ("tray", tray, "#1d1e21", 0.35, 0), ("bars", bars, "#8a7a68", 0.3, 0), ("port", port, "#0d0d0f", 0.4, 0), ("lamps", lamps, "#b8651c", 0.2, 0)]
