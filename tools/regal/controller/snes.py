from _pad import *

P = Pad(0.63, 0.09)
BOUNDS, FACES, FAR = bounds(0.86, 0.80), 30000, 0.03
INK = "#4d4d55"
CX = 0.405
KEYS = {"x": (CX, 0.105), "a": (CX + 0.115, 0.0), "b": (CX, -0.105), "y": (CX - 0.115, 0.0)}
PRINTS = [P.print("logo", 0.0, 0.155, 0.30, 0.075, color=INK), P.print("select", -0.125, -0.115, 0.10, 0.026, text="SELECT", color=INK), P.print("start", 0.045, -0.115, 0.09, 0.026, text="START", color=INK),
          *[P.print(k, x, y, 0.035, 0.035, text=k.upper(), color=INK) for k, (x, y) in (("x", (CX - 0.098, 0.163)), ("a", (CX + 0.175, -0.093)), ("b", (CX + 0.098, -0.163)), ("y", (CX - 0.175, 0.093)))]]

def outline(u, v):
    return join(hyp(np.abs(u) - CX, v) - 0.315, rect(u, v - 0.035, CX, 0.235), 0.05)
def parts():
    t = P.t
    def body(u, v, w):
        d = groove(pillow(outline(u, v), w, t, t, 0.055), w + 0.01, 0.003, 0.006)
        d = pocket(d, hyp(u - CX, v) - 0.262, w, t - 0.04, 0.003)
        return pocket(d, np.abs(hyp(u + CX, v) - 0.165) - 0.004, w, t - 0.006, 0.002)
    def disc(u, v, w):
        d = rise(hyp(u - CX, v) - 0.258, w, 0.0, t - 0.002, 0.004)
        a, b = turn(u - CX, v, 42)
        return pocket(d, least(*[rect(a, b - k * 0.079, 0.146, 0.068, 0.068) for k in (-1, 1)]), w, t - 0.02, 0.003)
    def slots(u, v, w):
        a, b = turn(u - CX, v, 42)
        return rise(least(*[rect(a, b - k * 0.079, 0.143, 0.065, 0.065) for k in (-1, 1)]), w, 0.0, t - 0.004, 0.004)
    shoulders = lambda u, v, w: both(both(outline(u, v - 0.012), slab(np.abs(u), 0.20, 0.60), 0.01), both(slab(w, -0.045, 0.045), 0.19 - v), 0.014)
    solid = P.flat(body)
    key = lambda k: P.knobs((KEYS[k],), 0.057, 0.026, 0.012)
    return [("body", solid, "#bdb9b2", 0.45, 0.4), ("disc", P.flat(disc), "#71747c", 0.45, 0), ("slots", P.flat(slots), "#bdb9b2", 0.45, 0), ("shoulders", P.flat(shoulders), "#b3b0ab", 0.45, 0), ("pad", P.cross(-CX, 0.0, 0.125, 0.045, 0.03), "#3d3d44", 0.5, 0),
            ("x", key("x"), "#2f53b8", 0.28, 0), ("a", key("a"), "#c42a2a", 0.28, 0), ("b", key("b"), "#e3b21d", 0.28, 0), ("y", key("y"), "#1d8f50", 0.28, 0),
            ("small", P.pills(((-0.115, -0.045), (0.055, -0.045)), 0.058, 0.021, 42, 0.012), "#55545c", 0.7, 0), P.holder(solid, 0.36, 0.17)]
