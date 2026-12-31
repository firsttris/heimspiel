from _pad import *

P = Pad(1.28, 0.14)
BOUNDS, FACES = bounds(0.95, 1.40, 0.75), 24000
CX, CY = 0.485, 0.255
KEYS = {"y": (CX, CY + 0.115), "b": (CX + 0.115, CY), "a": (CX, CY - 0.115), "x": (CX - 0.115, CY)}
PRINTS = [P.print("logo", 0.0, 0.045, 0.26, 0.07, color="#9a9da3")] + [P.print(k, x, y, 0.045, 0.045, text=k.upper(), color="#ffffff") for k, (x, y) in KEYS.items()]

def parts():
    t = P.t
    def body(u, v, w):
        a = np.abs(u)
        q = join(hyp(a - 0.43, v - 0.22) - 0.375, rect(u, v - 0.19, 0.40, 0.33, 0.05), 0.08)
        d = pillow(q, w, t, t, 0.095)
        d = join(d, horn(a, v, w, (0.60, 0.10, -0.04), (0.675, -0.50, -0.12), 0.185, 0.095), 0.10)
        d = both(d, w - t, 0.035)
        d = groove(d, w + 0.06, 0.003, 0.006)
        d = pocket(d, rect(u, v - 0.335, 0.235, 0.205, 0.05), w, t - 0.03, 0.01)
        return pocket(d, hyp(u + 0.485, v - 0.385) - 0.135, w, t - 0.02, 0.012)
    def card(u, v, w):
        d = rise(rect(u, v - 0.335, 0.225, 0.20, 0.045), w, 0.03, t - 0.006, 0.01)
        return pocket(d, rect(u, v - 0.325, 0.165, 0.118, 0.012), w, t - 0.02, 0.004)
    screen = lambda u, v, w: rise(rect(u, v - 0.325, 0.163, 0.116, 0.012), w, 0.03, t - 0.014, 0.001)
    def start(u, v, w):
        return rise(poly(u, v, [(-0.055, -0.115), (0.055, -0.115), (0.0, -0.030)]) - 0.008, w, 0.05, t + 0.014, 0.006)
    solid = P.flat(body)
    key = lambda k: P.knobs((KEYS[k],), 0.056, 0.028, 0.014)
    return [("body", solid, "#dfe0e0", 0.4, 0.4), ("card", P.flat(card), "#d3d5d6", 0.35, 0), ("screen", P.flat(screen), "#50685a", 0.14, 0), ("stick", P.stick(-0.485, 0.385, 0.095, 0.10), "#c9cbce", 0.5, 0),
            ("pad", P.cross(-0.455, 0.105, 0.115, 0.040, 0.03), "#c9cbce", 0.4, 0), ("y", key("y"), "#2c9a4a", 0.2, 0), ("b", key("b"), "#2f62c0", 0.2, 0), ("a", key("a"), "#cf342c", 0.2, 0), ("x", key("x"), "#e6b71f", 0.2, 0),
            ("start", P.flat(start), "#e08a2e", 0.3, 0), P.holder(solid, 0.76, 0.2, 0.06)]
